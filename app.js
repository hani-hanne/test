const GAS_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbxFBgqA-7yG7zJmWb8ffGx3SfHsJsFsdF8SePWS0fqOi9-mHWpqA7eSikGFiArTEkpXWQ/exec";
const DEADLINE_DATE = new Date("2027-01-01T23:59:59");

let allLetters = [];
let isUnlocked = false;

const $ = (id) => document.getElementById(id);
const statusBadge = $("status-badge");
const openWriteBtn = $("open-write-btn");
const drawWinnerBtn = $("draw-winner-btn");
const mailbox = $("mailbox");
const flyingEnvelope = $("flying-envelope");

// 1. เช็กสถานะวันหมดเขต
const now = new Date();
const isOpen = now < DEADLINE_DATE;
statusBadge.textContent = isOpen
  ? `เปิดรับจดหมายถึง ${DEADLINE_DATE.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })} น.`
  : "ปิดรับจดหมายแล้ว รอไขกุญแจเปิดตู้";
openWriteBtn.classList.toggle("hidden", !isOpen);

// เปิด-ปิด Modal
document.querySelectorAll(".close-btn").forEach((btn) => {
  btn.addEventListener("click", () => $(btn.dataset.close).classList.add("hidden"));
});
openWriteBtn.addEventListener("click", () => $("write-modal").classList.remove("hidden"));

// ยิง POST ไปยัง Apps Script แบบกระชับ
async function postGAS(payload) {
  const res = await fetch(GAS_WEB_APP_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error("Network error");
  return res.json();
}

// ย่อรูปก่อนส่ง
function resizeImage(file, maxWidth = 800) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// เล่นแอนิเมชั่นซองจดหมาย ("drop" เข้าตู้ / "pop-out" ออกจากตู้)
function playEnvelopeAnim(type, onDone) {
  flyingEnvelope.className = `envelope animate-${type}`;
  const duration = type === "drop" ? 1200 : 1100;

  setTimeout(() => {
    mailbox.classList.add("shake");
    if (type === "drop") mailbox.classList.add("has-mail");
  }, duration - 100);

  setTimeout(() => {
    flyingEnvelope.className = "envelope hidden";
    mailbox.classList.remove("shake");
    if (onDone) onDone();
  }, duration);
}

// 2. ส่งจดหมาย
$("letter-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("submit-letter-btn");
  btn.disabled = true;
  btn.textContent = "กำลังส่ง...";

  const file = $("sender-image").files[0];
  try {
    const result = await postGAS({
      action: "submitLetter",
      name: $("sender-name").value.trim(),
      address: $("sender-address").value.trim(),
      phone: $("sender-phone").value.trim(),
      message: $("sender-message").value.trim(),
      imageName: file ? file.name : "",
      imageBase64: file ? await resizeImage(file) : ""
    });

    if (result.status !== "success") throw new Error(result.message);
    $("write-modal").classList.add("hidden");
    $("letter-form").reset();
    playEnvelopeAnim("drop");
  } catch (err) {
    alert(err.message || "ส่งจดหมายไม่สำเร็จ");
  } finally {
    btn.disabled = false;
    btn.textContent = "พับซอง & ส่งเข้าตู้";
  }
});

// 3. ไขกุญแจ
$("keyhole-btn").addEventListener("click", () => {
  if (isUnlocked) return drawRandomWinner();
  $("unlock-modal").classList.remove("hidden");
});

$("unlock-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("unlock-submit-btn");
  btn.disabled = true;
  btn.textContent = "กำลังไข...";

  try {
    const result = await postGAS({ action: "getLetters", password: $("admin-password").value });
    if (result.status !== "success") throw new Error(result.message || "รหัสผ่านไม่ถูกต้อง");

    allLetters = result.letters;
    isUnlocked = true;
    $("unlock-modal").classList.add("hidden");
    document.querySelector(".keyhole-icon").textContent = "🔓";
    statusBadge.textContent = `ปลดล็อกแล้ว! มีจดหมาย ${allLetters.length} ฉบับ`;
    openWriteBtn.classList.add("hidden");
    drawWinnerBtn.classList.remove("hidden");
  } catch (err) {
    alert(err.message || "เชื่อมต่อไม่สำเร็จ");
  } finally {
    btn.disabled = false;
    btn.textContent = "ไขกุญแจ";
  }
});

// 4. สุ่มหยิบจดหมายผู้โชคดี
function drawRandomWinner() {
  if (!allLetters.length) return alert("ยังไม่มีจดหมายในตู้เลย!");
  const winner = allLetters[Math.floor(Math.random() * allLetters.length)];

  playEnvelopeAnim("pop-out", () => {
    $("winner-name").textContent = winner.name;
    $("winner-message").textContent = winner.message || "(ไม่ได้เขียนข้อความเพิ่มเติม)";

    const imgBox = $("winner-image-box");
    $("winner-image").src = winner.imageUrl || "";
    imgBox.classList.toggle("hidden", !winner.imageUrl);

    $("winner-modal").classList.remove("hidden");
  });
}

drawWinnerBtn.addEventListener("click", drawRandomWinner);
$("draw-again-btn").addEventListener("click", () => {
  $("winner-modal").classList.add("hidden");
  setTimeout(drawRandomWinner, 200);
});

// สร้างเกล็ดหิมะลอยเบาๆ ต้อนรับคริสต์มาส & ปีใหม่
(function createSnowflakes() {
  const container = $("snow-container");
  if (!container) return;
  const flakes = ["❄", "❅", "•", "✦"];

  for (let i = 0; i < 24; i++) {
    const flake = document.createElement("span");
    flake.className = "snowflake";
    flake.textContent = flakes[i % flakes.length];
    flake.style.left = Math.random() * 100 + "vw";
    flake.style.fontSize = (Math.random() * 10 + 10) + "px";
    flake.style.animationDuration = (Math.random() * 6 + 7) + "s";
    flake.style.animationDelay = (Math.random() * 5) + "s";
    container.appendChild(flake);
  }
})();

// ลูกเล่นกระพริบปิ๊บป๊อปแป๊บ (ดาว + ประกายไฟ)
(function createTwinkles() {
  const symbols = ["✦", "✧", "⋆", "✵"];
  const colors = ["#f7e49c", "#fffdf9", "#f3b6b6", "#b8d8e8"];

  for (let i = 0; i < 18; i++) {
    const star = document.createElement("span");
    star.className = "twinkle-star";
    star.textContent = symbols[i % symbols.length];
    star.style.left = (Math.random() * 94 + 3) + "vw";
    star.style.top = (Math.random() * 75 + 4) + "vh";
    star.style.color = colors[i % colors.length];
    star.style.fontSize = (Math.random() * 10 + 11) + "px";
    star.style.animationDuration = (Math.random() * 1.6 + 1.1) + "s"; // กระพริบไว-ช้าสลับกัน
    star.style.animationDelay = (Math.random() * 2.5) + "s";
    document.body.appendChild(star);
  }
})();