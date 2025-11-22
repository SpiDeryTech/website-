// ============================================================
//  FULL ONE-FILE SCRIPT HOST (WORKS ON GITHUB, RENDER, REPLIT)
// ============================================================

const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const shortid = require("shortid");
const fs = require("fs-extra");
const path = require("path");

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// -----------------------
// JSON Database (auto-create)
// -----------------------
const DB_PATH = path.join(__dirname, "db.json");
if (!fs.existsSync(DB_PATH)) {
    fs.writeJsonSync(DB_PATH, { scripts: {}, keys: {} });
}
function db() { return fs.readJsonSync(DB_PATH); }
function save(data) { fs.writeJsonSync(DB_PATH, data, { spaces: 2 }); }

// -----------------------
// OWNER KEY
// -----------------------
const OWNER_KEY = process.env.OWNER_KEY || "CHANGE_ME_OWNER_KEY";

// -----------------------
// Browser Detection
// -----------------------
function isBrowser(ua) {
    if (!ua) return false;
    const browserPattern = /mozilla|chrome|safari|firefox|edge|msie|trident/i;
    const executorPattern = /roblox|syn|krnl|script|lua|wininet|executor|curl|wget/i;

    if (executorPattern.test(ua)) return false;
    if (browserPattern.test(ua)) return true;
    return false;
}

// -----------------------
// OWNER Middleware
// -----------------------
function requireOwner(req, res, next) {
    const key = req.get("x-owner-key") || req.query.owner_key || req.body.owner_key;
    if (key !== OWNER_KEY) return res.status(401).send("Unauthorized");
    next();
}

// ============================================================
//  ADMIN PANEL (INLINE HTML)
// ============================================================
app.get("/", (req, res) => {
    res.send(`
<!DOCTYPE html>
<html>
<head>
<title>Script Host Admin</title>
<style>
body { font-family: Arial; padding: 20px; max-width: 800px; margin: auto; }
textarea { width: 100%; height: 200px; }
input { width: 100%; padding: 8px; margin: 5px 0; }
button { padding: 10px 14px; margin-top: 10px; }
.card { border: 1px solid #ddd; padding: 15px; border-radius: 6px; margin-bottom: 20px; }
pre { background: #222; color: #0f0; padding: 10px; }
</style>
</head>
<body>

<h2>Owner Admin Panel</h2>

<div class="card">
    <label>Owner Key</label>
    <input id="owner" placeholder="OWNER_KEY" />
</div>

<div class="card">
    <label>Script Name</label>
    <input id="name" placeholder="Name" />

    <label>Lua Code</label>
    <textarea id="code">print("Hello!")</textarea>

    <button onclick="createScript()">Create Script</button>
    <pre id="result"></pre>
</div>

<div class="card">
    <label>Script ID</label>
    <input id="sid" placeholder="Script ID" />

    <button onclick="genKey()">Generate Key</button>
    <pre id="keyBox"></pre>
</div>

<script>
async function createScript() {
    let r = await fetch("/admin/create", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-owner-key": document.getElementById("owner").value
        },
        body: JSON.stringify({
            name: document.getElementById("name").value,
            code: document.getElementById("code").value
        })
    });
    document.getElementById("result").innerText = await r.text();
}

async function genKey() {
    let r = await fetch("/key/generate", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-owner-key": document.getElementById("owner").value
        },
        body: JSON.stringify({
            scriptId: document.getElementById("sid").value
        })
    });
    document.getElementById("keyBox").innerText = await r.text();
}
</script>

</body>
</html>
    `);
});

// ============================================================
//  CREATE SCRIPT
// ============================================================
app.post("/admin/create", requireOwner, (req, res) => {
    const { name, code } = req.body;
    const data = db();
    const id = shortid.generate();

    data.scripts[id] = { id, name, code, created: Date.now() };
    save(data);

    const endpoint = `${req.protocol}://${req.get("host")}/api/get/${id}`;
    const loadstring = `loadstring(game:HttpGet("${endpoint}?key=YOUR_KEY_HERE"))()`;

    res.send(JSON.stringify({ id, endpoint, loadstring }, null, 2));
});

// ============================================================
//  GENERATE KEY
// ============================================================
app.post("/key/generate", requireOwner, (req, res) => {
    const { scriptId } = req.body;
    const data = db();

    if (!data.scripts[scriptId]) return res.status(400).send("Invalid Script ID");

    const key = shortid.generate();
    data.keys[key] = { key, scriptId, created: Date.now() };
    save(data);

    res.send(JSON.stringify({ key, scriptId }, null, 2));
});

// ============================================================
//  API GET — SECURE DELIVERY
// ============================================================
app.get("/api/get/:id", (req, res) => {
    const ua = req.get("user-agent") || "";
    const key = req.query.key || "";
    const data = db();

    const script = data.scripts[req.params.id];
    if (!script) return res.status(404).send("Not Found");

    const validKey = data.keys[key] && data.keys[key].scriptId === req.params.id;

    // -------------- BROWSER BLOCK --------------
    if (isBrowser(ua) && !validKey) {
        return res.type("text/plain").send("Sorry You can’t access The Code Mr Skidder");
    }

    // -------------- VALID EXECUTOR --------------
    res.type("text/plain").send(script.code);
});

// ============================================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Server running on port", PORT));
