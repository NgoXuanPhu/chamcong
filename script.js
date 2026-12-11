const firebaseConfig = {
  apiKey: "AIzaSyCW43jcUFH4Py-tnjFNPKI9rMgcx4iviNA",
  authDomain: "chamcong-212a0.firebaseapp.com",
  projectId: "chamcong-212a0",
  storageBucket: "chamcong-212a0.firebasestorage.app",
  messagingSenderId: "763655777873",
  appId: "1:763655777873:web:c88e907c72e4e9315bd270",
  measurementId: "G-TS2JWYQ6Y5"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

const RATES = {
  MusicBox: 25000,
  Photobooth: 23000,
  MusicBoxOvertime: 30000
};

// Mốc tính tăng ca MusicBox: sau 02:30 (2 giờ 30 phút sáng)
const MUSICBOX_OT_MINUTES = 2 * 60 + 30;

const PENDING_DOC_REF = db.collection("app_state").doc("pending_checkin");
const SHIFTS_COL = db.collection("shifts");
const RECORDS_COL = db.collection("records");

let shiftsCache = [];
let recordsCache = [];
let pendingCache = null;

let tempCheckinPhoto = "";
let tempCheckoutPhoto = "";

function getNowParts() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  return {
    date: `${yyyy}-${mm}-${dd}`,
    time: `${hh}:${min}`,
    month: `${yyyy}-${mm}`,
    datetimeLocal: `${yyyy}-${mm}-${dd}T${hh}:${min}`
  };
}

function updateClock() {
  const now = new Date();
  const el = document.getElementById("liveClock");
  if (el) {
    el.textContent = now.toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  }
}

function fillRealtimeInputs() {
  const parts = getNowParts();
  document.getElementById("ciDate").value = parts.date;
  document.getElementById("ciTime").value = parts.time;
  document.getElementById("coDate").value = parts.date;
  document.getElementById("coTime").value = parts.time;
}

/* NÉN ẢNH BẰNG HTML5 CANVAS ĐỂ LƯU TRỰC TIẾP VÀO FIRESTORE */
function compressImageWithCanvas(file, maxWidth = 800, quality = 0.65) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được file ảnh"));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error("Không tải được ảnh lên Canvas"));
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        const compressedBase64 = canvas.toDataURL("image/jpeg", quality);
        resolve(compressedBase64);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ĐỒNG BỘ REALTIME TỪ FIRESTORE */
function subscribeFirestore() {
  PENDING_DOC_REF.onSnapshot((doc) => {
    pendingCache = doc.exists ? doc.data() : null;
    renderPendingBanner();
  });

  SHIFTS_COL.orderBy("createdAt", "asc").onSnapshot((snap) => {
    shiftsCache = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (document.getElementById("page-timesheet").classList.contains("active")) {
      renderTimesheet();
    }
  });

  RECORDS_COL.orderBy("createdAt", "desc").onSnapshot((snap) => {
    recordsCache = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (document.getElementById("page-records").classList.contains("active")) {
      renderRecords();
    }
  });
}

/* SIDEBAR & NAVIGATION */
function toggleSidebar(open) {
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("overlay");
  sidebar.classList.toggle("open", open);
  overlay.classList.toggle("show", open);
}

function switchPage(pageName) {
  document.querySelectorAll(".page").forEach((p) => p.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach((n) => n.classList.remove("active"));

  document.getElementById(`page-${pageName}`).classList.add("active");
  document.querySelector(`.nav-item[data-page="${pageName}"]`).classList.add("active");

  const titles = {
    home: "Trang chủ",
    records: "Biên bản",
    timesheet: "Bảng tính công"
  };
  document.getElementById("pageTitle").textContent = titles[pageName] || "Trang chủ";
  toggleSidebar(false);

  if (pageName === "home") {
    fillRealtimeInputs();
    renderPendingBanner();
  } else if (pageName === "records") {
    document.getElementById("recDatetime").value = getNowParts().datetimeLocal;
    renderRecords();
  } else if (pageName === "timesheet") {
    renderTimesheet();
  }
}

/* CHECK-IN / CHECK-OUT TABS */
function switchShiftTab(tab) {
  if (tab === "checkin" && pendingCache) {
    document.getElementById("alertModalText").textContent =
      `Ca tại ${pendingCache.location} lúc ${pendingCache.checkinTime} (${pendingCache.checkinDate}) chưa được Check-out.`;
    document.getElementById("alertModal").classList.remove("hidden");
    return;
  }

  const isCheckin = tab === "checkin";
  document.getElementById("tabCheckin").classList.toggle("active", isCheckin);
  document.getElementById("tabCheckout").classList.toggle("active", !isCheckin);
  document.getElementById("checkinForm").classList.toggle("hidden", !isCheckin);
  document.getElementById("checkoutForm").classList.toggle("hidden", isCheckin);

  fillRealtimeInputs();
  renderPendingBanner();
}

function closeAlertModal() {
  document.getElementById("alertModal").classList.add("hidden");
}

function confirmSwitchToCheckout() {
  closeAlertModal();
  document.getElementById("tabCheckin").classList.remove("active");
  document.getElementById("tabCheckout").classList.add("active");
  document.getElementById("checkinForm").classList.add("hidden");
  document.getElementById("checkoutForm").classList.remove("hidden");

  if (pendingCache && pendingCache.location) {
    document.getElementById("coLocation").value = pendingCache.location;
  }
  fillRealtimeInputs();
  renderPendingBanner();
}

function renderPendingBanner() {
  const banner = document.getElementById("activeShiftInfo");
  if (!banner) return;
  if (pendingCache) {
    banner.textContent = `Đang có ca mở: ${pendingCache.location} — Vào ca lúc ${pendingCache.checkinTime} ngày ${pendingCache.checkinDate}`;
  } else {
    banner.textContent = "Chưa có ca Check-in nào đang mở. Bạn vẫn có thể nhập giờ Check-out nếu cần.";
  }
}

/* XỬ LÝ & NÉN ẢNH TỪ THƯ VIỆN QUA CANVAS */
async function previewImage(input, previewId) {
  const file = input.files && input.files[0];
  const container = document.getElementById(previewId);
  if (!file) {
    container.innerHTML = "";
    if (previewId === "ciPreview") tempCheckinPhoto = "";
    if (previewId === "coPreview") tempCheckoutPhoto = "";
    return;
  }

  try {
    const compressed = await compressImageWithCanvas(file, 800, 0.65);
    container.innerHTML = `<img src="${compressed}" alt="Ảnh minh chứng" />`;
    if (previewId === "ciPreview") tempCheckinPhoto = compressed;
    if (previewId === "coPreview") tempCheckoutPhoto = compressed;
  } catch (err) {
    console.error(err);
    alert("Không thể xử lý ảnh này, vui lòng chọn ảnh khác.");
  }
}

/* LƯU CHECK-IN */
async function handleCheckinSubmit(e) {
  e.preventDefault();
  if (pendingCache) {
    document.getElementById("alertModalText").textContent =
      `Bạn đã Check-in ca ${pendingCache.location} (${pendingCache.checkinDate} ${pendingCache.checkinTime}) nhưng chưa Check-out. Xác nhận để chuyển sang phần Check-out.`;
    document.getElementById("alertModal").classList.remove("hidden");
    return;
  }

  const btn = e.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = "Đang lưu...";

  try {
    const checkinData = {
      location: document.getElementById("ciLocation").value,
      checkinDate: document.getElementById("ciDate").value,
      checkinTime: document.getElementById("ciTime").value,
      checkinPhoto: tempCheckinPhoto,
      createdAt: Date.now()
    };

    await PENDING_DOC_REF.set(checkinData);

    tempCheckinPhoto = "";
    document.getElementById("ciPhoto").value = "";
    document.getElementById("ciPreview").innerHTML = "";
    alert("Đã lưu Check-in lên Firestore!");
    fillRealtimeInputs();
  } catch (err) {
    console.error(err);
    alert("Lỗi khi lưu Check-in. Kiểm tra lại Firestore Database!");
  } finally {
    btn.disabled = false;
    btn.textContent = "Lưu Check-in";
  }
}

/* LƯU CHECK-OUT */
async function handleCheckoutSubmit(e) {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = "Đang lưu...";

  try {
    const coDate = document.getElementById("coDate").value;
    const coTime = document.getElementById("coTime").value;
    const coLocation = document.getElementById("coLocation").value;

    const shift = {
      location: pendingCache ? pendingCache.location || coLocation : coLocation,
      checkinDate: pendingCache ? pendingCache.checkinDate : coDate,
      checkinTime: pendingCache ? pendingCache.checkinTime : coTime,
      checkinPhoto: pendingCache ? pendingCache.checkinPhoto || "" : "",
      checkoutDate: coDate,
      checkoutTime: coTime,
      checkoutPhoto: tempCheckoutPhoto,
      multiplier: 1,
      createdAt: Date.now()
    };

    await SHIFTS_COL.add(shift);
    await PENDING_DOC_REF.delete().catch(() => {});

    tempCheckoutPhoto = "";
    document.getElementById("coPhoto").value = "";
    document.getElementById("coPreview").innerHTML = "";
    alert("Đã lưu Check-out lên Firestore!");
    switchPage("timesheet");
  } catch (err) {
    console.error(err);
    alert("Lỗi khi lưu Check-out. Kiểm tra lại Firestore Database!");
  } finally {
    btn.disabled = false;
    btn.textContent = "Lưu Check-out & Tính công";
  }
}

/* BIÊN BẢN */
async function handleRecordSubmit(e) {
  e.preventDefault();
  const record = {
    name: document.getElementById("recName").value.trim(),
    violation: document.getElementById("recViolation").value.trim(),
    datetime: document.getElementById("recDatetime").value,
    fine: Number(document.getElementById("recFine").value) || 0,
    createdAt: Date.now()
  };

  await RECORDS_COL.add(record);
  e.target.reset();
  document.getElementById("recDatetime").value = getNowParts().datetimeLocal;
}

function renderRecords() {
  const listEl = document.getElementById("recordsList");
  if (!recordsCache.length) {
    listEl.innerHTML = `<p class="record-meta">Chưa có biên bản nào.</p>`;
    return;
  }

  listEl.innerHTML = recordsCache
    .map(
      (r) => `
      <div class="record-item">
        <div>
          <strong>${escapeHtml(r.name)}</strong> — <span>${escapeHtml(r.violation)}</span>
          <div class="record-meta">Thời gian: ${(r.datetime || "").replace("T", " ")}</div>
        </div>
        <div class="record-fine">-${formatMoney(r.fine)}</div>
      </div>
    `
    )
    .join("");
}

/* TÍNH GIỜ & TIỀN LƯƠNG */
function calculateShiftPay(shift) {
  const start = new Date(`${shift.checkinDate}T${shift.checkinTime}`);
  let end = new Date(`${shift.checkoutDate}T${shift.checkoutTime}`);

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return { hours: 0, pay: 0 };
  }
  if (end < start) {
    end = new Date(end.getTime() + 24 * 60 * 60 * 1000);
  }

  const totalMinutes = Math.max(0, (end - start) / (1000 * 60));
  const hours = totalMinutes / 60;
  const mult = Number(shift.multiplier) || 1;

  let basePay = 0;
  if (shift.location === "Photobooth") {
    basePay = hours * RATES.Photobooth;
  } else {
    let normalMins = 0;
    let otMins = 0;
    const stepMins = 1;

    for (let m = 0; m < totalMinutes; m += stepMins) {
      const cur = new Date(start.getTime() + m * 60000);
      const minsOfDay = cur.getHours() * 60 + cur.getMinutes();
      if (minsOfDay >= MUSICBOX_OT_MINUTES && cur.getHours() < 12) {
        otMins += stepMins;
      } else {
        normalMins += stepMins;
      }
    }

    basePay = (normalMins / 60) * RATES.MusicBox + (otMins / 60) * RATES.MusicBoxOvertime;
  }

  return {
    hours,
    pay: Math.round(basePay * mult)
  };
}

function formatDayAndDatetime(dateStr, timeStr) {
  const dt = new Date(`${dateStr}T${timeStr}`);
  if (isNaN(dt.getTime())) return `${dateStr} ${timeStr}`;
  const days = ["CN", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
  const dayName = days[dt.getDay()];
  return `${dayName}, ${dateStr} ${timeStr}`;
}

function renderTimesheet() {
  const monthVal = document.getElementById("monthFilter").value || getNowParts().month;
  const shifts = shiftsCache.filter((s) => (s.checkinDate || "").startsWith(monthVal));
  const records = recordsCache.filter((r) => (r.datetime || "").startsWith(monthVal));

  const tbody = document.getElementById("timesheetBody");
  let totalHours = 0;
  let grossPay = 0;

  if (!shifts.length) {
    tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;color:#a799bd;">Không có dữ liệu ca làm trong tháng ${monthVal}.</td></tr>`;
  } else {
    tbody.innerHTML = shifts
      .map((s, idx) => {
        const calc = calculateShiftPay(s);
        totalHours += calc.hours;
        grossPay += calc.pay;

        const ciImg = s.checkinPhoto
          ? `<img src="${s.checkinPhoto}" class="thumb-img" onclick="viewPhoto('${s.checkinPhoto}')" />`
          : `<span style="color:#a799bd;">—</span>`;
        const coImg = s.checkoutPhoto
          ? `<img src="${s.checkoutPhoto}" class="thumb-img" onclick="viewPhoto('${s.checkoutPhoto}')" />`
          : `<span style="color:#a799bd;">—</span>`;

        return `
          <tr>
            <td>${idx + 1}</td>
            <td>${formatDayAndDatetime(s.checkinDate, s.checkinTime)}</td>
            <td>${ciImg}</td>
            <td>${formatDayAndDatetime(s.checkoutDate, s.checkoutTime)}</td>
            <td>${coImg}</td>
            <td>${escapeHtml(s.location)}</td>
            <td>${calc.hours.toFixed(2)}h</td>
            <td><strong>${formatMoney(calc.pay)}</strong></td>
            <td>
              <select class="mult-select" onchange="changeMultiplier('${s.id}', this.value)">
                <option value="1" ${Number(s.multiplier) === 1 ? "selected" : ""}>x1</option>
                <option value="1.5" ${Number(s.multiplier) === 1.5 ? "selected" : ""}>x1.5</option>
                <option value="2" ${Number(s.multiplier) === 2 ? "selected" : ""}>x2</option>
              </select>
            </td>
            <td>
              <div class="action-group">
                <button class="edit-btn" onclick="openEditModal('${s.id}')">Sửa</button>
                <button class="delete-btn" onclick="deleteShift('${s.id}')">Xóa</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  const totalFine = records.reduce((sum, r) => sum + (Number(r.fine) || 0), 0);
  const netPay = Math.max(0, grossPay - totalFine);

  document.getElementById("totalHoursText").textContent = `${totalHours.toFixed(2)}h`;
  document.getElementById("grossSalaryText").textContent = formatMoney(grossPay);
  document.getElementById("totalFineText").textContent = `-${formatMoney(totalFine)}`;
  document.getElementById("netSalaryText").textContent = formatMoney(netPay);
}

async function changeMultiplier(id, value) {
  await SHIFTS_COL.doc(id).update({ multiplier: Number(value) || 1 });
}

function openEditModal(id) {
  const shift = shiftsCache.find((s) => s.id === id);
  if (!shift) return;

  document.getElementById("editShiftId").value = shift.id;
  document.getElementById("editLocation").value = shift.location;
  document.getElementById("editCiDatetime").value = `${shift.checkinDate}T${shift.checkinTime}`;
  document.getElementById("editCoDatetime").value = `${shift.checkoutDate}T${shift.checkoutTime}`;
  document.getElementById("editMultiplier").value = shift.multiplier || 1;
  document.getElementById("editModal").classList.remove("hidden");
}

function closeEditModal() {
  document.getElementById("editModal").classList.add("hidden");
}

async function saveEditedShift(e) {
  e.preventDefault();
  const id = document.getElementById("editShiftId").value;
  const ciVal = document.getElementById("editCiDatetime").value;
  const coVal = document.getElementById("editCoDatetime").value;
  const [ciDate, ciTime] = ciVal.split("T");
  const [coDate, coTime] = coVal.split("T");

  await SHIFTS_COL.doc(id).update({
    location: document.getElementById("editLocation").value,
    checkinDate: ciDate,
    checkinTime: ciTime,
    checkoutDate: coDate,
    checkoutTime: coTime,
    multiplier: Number(document.getElementById("editMultiplier").value) || 1
  });

  closeEditModal();
}
async function deleteShift(id) {
  const shift = shiftsCache.find((s) => s.id === id);
  const label = shift
    ? `${shift.location} (${shift.checkinDate} ${shift.checkinTime})`
    : "ca làm này";

  if (!confirm(`Bạn có chắc muốn xóa ${label} không?`)) return;

  try {
    await SHIFTS_COL.doc(id).delete();
  } catch (err) {
    console.error(err);
    alert("Lỗi khi xóa ca làm trên Firestore!");
  }
}

function viewPhoto(src) {
  const win = window.open("");
  if (win) {
    win.document.write(`<img src="${src}" style="max-width:100%;height:auto;background:#000;" />`);
  }
}

/* XUẤT EXCEL (.CSV CÓ BOM TIẾNG VIỆT) */
function exportToExcel() {
  const monthVal = document.getElementById("monthFilter").value || getNowParts().month;
  const shifts = shiftsCache.filter((s) => (s.checkinDate || "").startsWith(monthVal));

  const rows = [
    ["STT", "Check-in", "Check-out", "Vị trí", "Số giờ", "Hệ số nhân", "Tiền nhận (VNĐ)"]
  ];

  let sumHours = 0;
  let sumPay = 0;

  shifts.forEach((s, i) => {
    const calc = calculateShiftPay(s);
    sumHours += calc.hours;
    sumPay += calc.pay;
    rows.push([
      i + 1,
      formatDayAndDatetime(s.checkinDate, s.checkinTime),
      formatDayAndDatetime(s.checkoutDate, s.checkoutTime),
      s.location,
      calc.hours.toFixed(2),
      `x${s.multiplier || 1}`,
      calc.pay
    ]);
  });

  rows.push(["", "", "", "TỔNG CỘNG", sumHours.toFixed(2), "", sumPay]);

  const csvContent =
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bang-tinh-cong-${monthVal}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function formatMoney(num) {
  return `${Number(num || 0).toLocaleString("vi-VN")}đ`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* KHỞI TẠO */
document.addEventListener("DOMContentLoaded", () => {
  updateClock();
  setInterval(updateClock, 1000);
  fillRealtimeInputs();
  document.getElementById("monthFilter").value = getNowParts().month;
  document.getElementById("recDatetime").value = getNowParts().datetimeLocal;
  subscribeFirestore();
});
