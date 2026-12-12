import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-config.js";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = (id) => document.getElementById(id);
const operatorButtons = document.querySelectorAll(".operator-btn");
const operatorMessage = $("operatorMessage");
const awbInput = $("awbInput");
const scanButton = $("scanButton");

let selectedOperator = null;
let scannedAwb = new Set();
let history = [];
let expeditionCounts = { "SPX": 0, "J&T": 0, "J&T CARGO": 0, "JNE": 0, "LEX": 0 };
let isProcessing = false;
let currentUser = null;

const DEVICE_NAME = "WEB-SCANNER";
const OPERATORS = ["Faisal", "Ali", "Nadila"];
const SESSION_DATE_KEY = "instore_web_work_date";
const SESSION_ID_KEY = "instore_web_session_id";

function localDateParts(date = new Date()) {
    const dd = String(date.getDate()).padStart(2, "0");
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    return { workDate: `${dd}/${mm}/${date.getFullYear()}`, scanDate: `${dd}/${mm}/${date.getFullYear()}` };
}
function getSession() {
    const today = localDateParts().workDate;
    if (localStorage.getItem(SESSION_DATE_KEY) !== today) {
        localStorage.setItem(SESSION_DATE_KEY, today);
        localStorage.setItem(SESSION_ID_KEY, "1");
    }
    return { workDate: today, sessionId: Math.max(1, Number(localStorage.getItem(SESSION_ID_KEY)) || 1) };
}
function setSession(id) {
    localStorage.setItem(SESSION_DATE_KEY, localDateParts().workDate);
    localStorage.setItem(SESSION_ID_KEY, String(id));
}
function updateSessionDisplay() {
    $("sessionDisplay").textContent = `Sesi ${getSession().sessionId}`;
}
function setCloudStatus(text, online = true) {
    $("cloudStatusText").textContent = text;
    $("cloudStatusDot").style.background = online ? "#16a34a" : "#dc2626";
}
function showAuthMessage(message, isError = true) {
    $("authMessage").textContent = message;
    $("authMessage").style.color = isError ? "#b91c1c" : "#15803d";
}
function showApp() {
    $("authScreen").hidden = true;
    $("appContainer").hidden = false;
    $("currentDate").textContent = new Date().toLocaleDateString("id-ID", {
        weekday: "long", day: "numeric", month: "long", year: "numeric"
    });
    updateSessionDisplay();
}
function showLogin() {
    $("authScreen").hidden = false;
    $("appContainer").hidden = true;
    currentUser = null;
    selectedOperator = null;
}
function resetSessionView() {
    scannedAwb = new Set();
    history = [];
    expeditionCounts = { "SPX": 0, "J&T": 0, "J&T CARGO": 0, "JNE": 0, "LEX": 0 };
    updateStats();
    renderHistory();
}
function detectExpedition(awb) {
    const value = awb.trim().toUpperCase();
    if (value.startsWith("SPX")) return "SPX";
    if (value.startsWith("JNEB") && value.length === 15) return "JNE";
    if (value.startsWith("JY") && value.length === 13) return "JNE";
    if (value.startsWith("JY") && value.length === 12) return "J&T";
    if (value.startsWith("JX")) return "J&T";
    if (value.startsWith("570") || value.startsWith("300") || value.startsWith("201")) return "J&T CARGO";
    if (value.startsWith("CM") || value.startsWith("JT") || value.startsWith("TG")) return "JNE";
    if (value.startsWith("LXAD") || value.startsWith("JNAP") || value.startsWith("70") || value.startsWith("007") || value.startsWith("JZ")) return "LEX";
    return "Tidak Dikenal";
}
function validateAwb(awb, expedition) {
    const validLengths = { "SPX": [17], "J&T": [12], "J&T CARGO": [12], "JNE": [12, 13], "LEX": [10, 12, 15] };
    if (awb.toUpperCase().startsWith("JNEB")) return awb.length === 15;
    return (validLengths[expedition] || []).includes(awb.length);
}
function showResult(message, type) {
    const result = $("scanResult");
    result.className = "scan-result";
    result.textContent = message;
    result.style.background = type === "success" ? "#ecfdf5" : "#fef2f2";
    result.style.color = type === "success" ? "#15803d" : "#b91c1c";
}
function updateStats() {
    $("totalScan").textContent = history.length;
    $("countSPX").textContent = expeditionCounts["SPX"];
    $("countJT").textContent = expeditionCounts["J&T"];
    $("countJTCargo").textContent = expeditionCounts["J&T CARGO"];
    $("countJNE").textContent = expeditionCounts["JNE"];
    $("countLEX").textContent = expeditionCounts["LEX"];
    $("historyCount").textContent = `${history.length} data`;
}
function renderHistory() {
    const body = $("historyBody");
    body.replaceChildren();
    if (!history.length) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 6; td.className = "empty-state"; td.textContent = "Belum ada aktivitas scan.";
        tr.appendChild(td); body.appendChild(tr); return;
    }
    history.forEach((item, index) => {
        const tr = document.createElement("tr");
        [String(index + 1), item.awb, item.expedition, item.operator_name, item.status, item.scan_time].forEach(value => {
            const td = document.createElement("td"); td.textContent = value; tr.appendChild(td);
        });
        body.appendChild(tr);
    });
}
function updateCountsFromHistory() {
    expeditionCounts = { "SPX": 0, "J&T": 0, "J&T CARGO": 0, "JNE": 0, "LEX": 0 };
    scannedAwb = new Set();
    history.forEach(row => {
        scannedAwb.add(row.awb);
        if (Object.hasOwn(expeditionCounts, row.expedition)) expeditionCounts[row.expedition]++;
    });
    updateStats();
    renderHistory();
}
async function loadSessionHistory() {
    const session = getSession();
    setCloudStatus("Memuat data...");
    const { data, error } = await supabase
        .from("scan_data")
        .select("awb, expedition, operator_name, status, scan_time, created_at")
        .eq("device_name", DEVICE_NAME)
        .eq("work_date", session.workDate)
        .eq("session_id", session.sessionId)
        .order("created_at", { ascending: false })
        .limit(500);
    if (error) {
        setCloudStatus("Gagal memuat data", false);
        console.error("Load history error:", error);
        showResult("Gagal memuat riwayat dari Supabase. Periksa kebijakan RLS.", "error");
        return;
    }
    history = data || [];
    updateCountsFromHistory();
    setCloudStatus("Real-time Scanning");
}
async function processScan() {
    if (isProcessing) return;
    const awb = awbInput.value.trim().toUpperCase();
    if (!selectedOperator || !awb) return;
    const expedition = detectExpedition(awb);
    if (scannedAwb.has(awb)) {
        showResult("Duplikat: Nomor resi sudah pernah berhasil discan.", "error");
        awbInput.value = ""; awbInput.focus(); return;
    }
    if (expedition === "Tidak Dikenal" || !validateAwb(awb, expedition)) {
        showResult("Resi tidak valid atau ekspedisi tidak dikenali.", "error");
        awbInput.value = ""; awbInput.focus(); return;
    }

    isProcessing = true;
    scanButton.disabled = true;
    const now = new Date();
    const session = getSession();
    const time = now.toLocaleTimeString("id-ID", { hour12: false });
    const payload = {
        awb,
        scan_date: session.workDate,
        scan_time: time,
        device_name: DEVICE_NAME,
        operator_name: selectedOperator,
        expedition,
        session_id: session.sessionId,
        work_date: session.workDate,
        status: "NORMAL"
    };
    const { data, error } = await supabase.from("scan_data").insert(payload)
        .select("awb, expedition, operator_name, status, scan_time, created_at").single();

    if (error) {
        if (error.code === "23505" || error.code === "409" || /duplicate|unique/i.test(error.message || "")) {
            showResult("Duplikat: Nomor resi sudah tercatat di database.", "error");
        } else {
            console.error("Insert scan error:", error);
            showResult(`Gagal menyimpan ke cloud: ${error.message || "periksa koneksi dan kebijakan RLS"}`, "error");
            setCloudStatus("Koneksi bermasalah", false);
        }
    } else {
        scannedAwb.add(awb);
        history.unshift(data);
        if (Object.hasOwn(expeditionCounts, expedition)) expeditionCounts[expedition]++;
        showResult(`Berhasil tersimpan: ${awb} · ${expedition}`, "success");
        setCloudStatus("Real-time Scanning");
        updateStats();
        renderHistory();
    }
    awbInput.value = "";
    isProcessing = false;
    scanButton.disabled = !selectedOperator;
    awbInput.focus();
}

$("loginForm").addEventListener("submit", async event => {
    event.preventDefault();
    const button = $("loginButton");
    button.disabled = true; button.textContent = "MEMERIKSA...";
    showAuthMessage("");
    const { data, error } = await supabase.auth.signInWithPassword({
        email: $("loginEmail").value.trim(),
        password: $("loginPassword").value
    });
    button.disabled = false; button.textContent = "MASUK";
    if (error) { showAuthMessage("Login gagal. Periksa email dan password akun Web Scanner."); return; }
    currentUser = data.user;
    showApp();
    await loadSessionHistory();
});
$("logoutButton").addEventListener("click", async () => {
    await supabase.auth.signOut();
    showLogin();
});
operatorButtons.forEach(button => button.addEventListener("click", () => {
    operatorButtons.forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    selectedOperator = button.dataset.operator;
    if (!OPERATORS.includes(selectedOperator)) { selectedOperator = null; return; }
    operatorMessage.textContent = `Operator aktif: ${selectedOperator}`;
    awbInput.disabled = false;
    scanButton.disabled = false;
    $("scannerHint").textContent = "Scanner siap digunakan. Pastikan kursor berada di kolom input.";
    awbInput.focus();
}));
scanButton.addEventListener("click", processScan);
awbInput.addEventListener("keydown", event => {
    if (event.key === "Enter") { event.preventDefault(); processScan(); }
});
$("endSessionButton").addEventListener("click", async () => {
    const current = getSession().sessionId;
    if (!confirm(`Akhiri sesi ${current} dan mulai sesi ${current + 1}?`)) return;
    setSession(current + 1);
    updateSessionDisplay();
    resetSessionView();
    selectedOperator = null;
    operatorButtons.forEach(item => item.classList.remove("active"));
    operatorMessage.textContent = "Sesi baru dimulai. Silakan pilih operator.";
    awbInput.disabled = true; scanButton.disabled = true; awbInput.value = "";
    $("scannerHint").textContent = "Pilih operator terlebih dahulu untuk mengaktifkan scanner.";
    await loadSessionHistory();
});
const { data: { session } } = await supabase.auth.getSession();
if (session) {
    currentUser = session.user;
    showApp();
    await loadSessionHistory();
} else {
    showLogin();
}
