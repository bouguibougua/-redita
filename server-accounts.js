"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { promisify } = require("node:util");

const deriveKey = promisify(crypto.scrypt);
const hash = value => crypto.createHash("sha256").update(value).digest("hex");
const sessionAge = 30 * 24 * 60 * 60;
const cookieName = "eredita_session";
const passwordOptions = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const maxAccountBodyBytes = 2 * 1024 * 1024;
const profileFields = ["neutral", "banks", "levels", "equipped", "claimedRewards", "destinyStars", "legendCollection", "legendStarterGiven"];
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function failure(status, message) {
  return Object.assign(new Error(message), { status });
}

function json(response, status, value, headers = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers
  });
  response.end(JSON.stringify(value));
}

async function readJson(request, maxBytes) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers["content-type"] || "")) {
    throw failure(415, "La requête doit être au format JSON.");
  }
  if (Number(request.headers["content-length"]) > maxBytes) throw failure(413, "La sauvegarde est trop volumineuse.");
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw failure(413, "La sauvegarde est trop volumineuse.");
    chunks.push(chunk);
  }
  let result;
  try { result = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch {}
  if (!isObject(result)) throw failure(400, "Requête invalide.");
  return result;
}

function readFile(filename) {
  try { return JSON.parse(fs.readFileSync(filename, "utf8")); }
  catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function writeFile(filename, data) {
  fs.mkdirSync(path.dirname(filename), { recursive: true, mode: 0o700 });
  const temporary = filename + "." + crypto.randomUUID();
  try {
    fs.writeFileSync(temporary, JSON.stringify(data), { flag: "wx", mode: 0o600, flush: true });
    fs.renameSync(temporary, filename);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

function snapshot(account) {
  return {
    account: { id: account.id, username: account.username },
    revision: account.revision,
    profile: account.profile,
    lastWrite: account.lastWrite
  };
}

function profileOf(value) {
  if (!isObject(value)) throw failure(400, "Sauvegarde invalide.");
  return Object.fromEntries(profileFields.filter(field => Object.hasOwn(value, field)).map(field => [field, value[field]]));
}

function credentials(body) {
  const username = typeof body.username === "string" ? body.username.trim().normalize("NFC") : "";
  if (!/^[\p{L}\p{N}_.-]{3,24}$/u.test(username)) {
    throw failure(400, "Le pseudo doit contenir 3 à 24 lettres, chiffres, points, tirets ou underscores.");
  }
  const { password } = body;
  if (typeof password !== "string" || !password) {
    throw failure(400, "Saisissez un mot de passe.");
  }
  return { username, key: hash(username.toLowerCase().normalize("NFC")), password };
}

function accountRoutes(directory) {
  const accountFile = key => path.join(directory, "players", key + ".json");
  const sessionFile = token => path.join(directory, "sessions", hash(token) + ".json");
  const rates = new Map();
  const dummySalt = crypto.randomBytes(16);
  let activeChecks = 0;
  let nextPrune = 0;

  function rateLimit(key, attr) {
    const now = Date.now();
    for (const [id, entry] of rates) if (entry.until <= now) rates.delete(id);
    const entry = rates.get(key) || { count: 0, until: now + 5 * 60 * 1000 };
    if (entry.count >= attr || rates.size >= 4096 && !rates.has(key)) {
      throw failure(429, "Trop de tentatives. Réessayez dans quelques minutes.");
    }
    entry.count += 1;
    rates.set(key, entry);
  }

  function currentSession(request) {
    const token = (request.headers.cookie || "").split(/;\s*/).find(item => item.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
    if (!token || !/^[\w-]{43}$/.test(token)) return null;
    const filename = sessionFile(token);
    const stored = readFile(filename);
    if (!stored) return null;
    if (stored.expires <= Date.now()) {
      fs.rmSync(filename, { force: true });
      return null;
    }
    const account = readFile(accountFile(stored.key));
    return account ? { account, key: stored.key, filename } : null;
  }

  function cookie(token, age, secure) {
    return `${cookieName}=${token}; Max-Age=${age}; Path=/; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;
  }

  function issueSession(credentialsKey, previous, secure) {
    const now = Date.now();
    const token = crypto.randomBytes(32).toString("base64url");
    const filename = sessionFile(token);
    writeFile(filename, { key: credentialsKey, expires: now + sessionAge * 1000 });
    if (previous) fs.rmSync(previous.filename, { force: true });
    if (nextPrune <= now) {
      nextPrune = now + 24 * 60 * 60 * 1000;
      for (const entry of fs.readdirSync(path.dirname(filename))) {
        if (!/^[a-f0-9]{64}\.json$/.test(entry)) continue;
        const candidate = path.join(path.dirname(filename), entry);
        if (readFile(candidate)?.expires <= now) fs.rmSync(candidate, { force: true });
      }
    }
    return { "Set-Cookie": cookie(token, sessionAge, secure) };
  }

  async function authenticate(request, body, register) {
    const { username, key, password } = credentials(body);
    const filename = accountFile(key);
    const initialProfile = register ? profileOf(body.profile ?? {}) : null;
    rateLimit("address:" + request.socket.remoteAddress, 30);
    rateLimit("player:" + key, 10);
    if (activeChecks >= 2) throw failure(429, "Le serveur est occupé. Réessayez dans un instant.");
    const existing = readFile(filename);
    if (register && existing) throw failure(409, "Ce pseudo est déjà utilisé.");
    const salt = existing ? Buffer.from(existing.salt, "hex") : register ? crypto.randomBytes(16) : dummySalt;
    activeChecks += 1;
    let derived;
    try { derived = await deriveKey(password, salt, 64, passwordOptions); }
    finally { activeChecks -= 1; }
    if (!register) {
      if (!existing || !crypto.timingSafeEqual(derived, Buffer.from(existing.passwordHash, "hex"))) {
        throw failure(401, "Pseudo ou mot de passe incorrect.");
      }
      return { key, account: readFile(filename) };
    }
    if (readFile(filename)) throw failure(409, "Ce pseudo est déjà utilisé.");
    const account = { id: crypto.randomUUID(), username, salt: salt.toString("hex"), passwordHash: derived.toString("hex"),
      profile: initialProfile, revision: 0, lastWrite: null };
    writeFile(filename, account);
    return { key, account };
  }

  return async function handle(request, response, action) {
    try {
      if (!directory) throw failure(503, "Les comptes joueurs nécessitent un espace de stockage privé et persistant sur le serveur.");
      const { method, headers } = request;
      const secure = Boolean(request.socket.encrypted || headers["x-forwarded-proto"] === "https");
      const hostname = new URL("http://" + headers.host).hostname;
      if (!secure && !["localhost", "127.0.0.1", "[::1]"].includes(hostname)) {
        throw failure(403, "Les comptes joueurs nécessitent une connexion HTTPS.");
      }
      if (method === "GET" && action === "session") {
        const session = currentSession(request);
        return json(response, 200, session ? snapshot(session.account) : { account: null });
      }
      if (!((method === "POST" && ["register", "login", "logout"].includes(action)) || (method === "PUT" && action === "profile"))) {
        throw failure(404, "Service de compte introuvable.");
      }
      const origin = (secure ? "https://" : "http://") + headers.host;
      if (headers["sec-fetch-site"] === "cross-site" || headers.origin && headers.origin !== origin) {
        throw failure(403, "Origine de la requête refusée.");
      }
      const maxBytes = action === "logout" ? 4096 : maxAccountBodyBytes;
      const body = await readJson(request, maxBytes);
      if (action === "register" || action === "login") {
        const { key, account } = await authenticate(request, body, action === "register");
        return json(response, action === "register" ? 201 : 200, snapshot(account), issueSession(key, currentSession(request), secure));
      }
      const session = currentSession(request);
      const matches = session && session.account.id === body.accountId;
      if (action === "logout") {
        if (session && !matches) throw failure(401, "La session a changé. Reconnectez-vous.");
        if (matches) fs.rmSync(session.filename, { force: true });
        return json(response, 200, { account: null }, { "Set-Cookie": cookie("", 0, secure) });
      }
      if (!matches) throw failure(401, "La session a expiré. Reconnectez-vous.");
      if (typeof body.writeId !== "string" || !uuid.test(body.writeId) ||
          !Number.isSafeInteger(body.revision) || body.revision < 0) throw failure(400, "Version de sauvegarde invalide.");
      const { account, key } = session;
      if (account.lastWrite === body.writeId && account.revision === body.revision + 1) return json(response, 200, snapshot(account));
      if (account.revision !== body.revision) {
        return json(response, 409, { ...snapshot(account), message: "La progression a changé sur un autre appareil." });
      }
      account.profile = profileOf(body.profile);
      account.revision += 1;
      account.lastWrite = body.writeId;
      writeFile(accountFile(key), account);
      return json(response, 200, snapshot(account));
    } catch (error) {
      if (!error.status) console.error("Service des comptes Eredità", error.code || error.name);
      if (!response.destroyed) json(response, error.status || 500, { message: error.status ? error.message : "Le service de compte est indisponible." });
      request.resume();
    }
  };
}

module.exports = { accountRoutes };
