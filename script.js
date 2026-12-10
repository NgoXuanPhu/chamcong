const STORAGE_KEYS = {
  SHIFTS: "sv_shifts_v1",
  PENDING: "sv_pending_checkin_v1",
  RECORDS: "sv_records_v1"
};

const RATES = {
  MusicBox: 25000,
  Photobooth: 23000,
  MusicBoxOvertime: 30000
};

// Mốc tính tăng ca MusicBox: sau 02:30 (2 giờ 30 phút sáng)
const MUSICBOX_OT_MINUTES = 2 * 60 + 30;

let tempCheckinPhoto = "";
let tempCheckoutPhoto = "";

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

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
  const pending = loadJSON(STORAGE_KEYS.PENDING, null);
  if (tab === "checkin" && pending) {
    document.getElementById("alertModalText").textContent =
      `Ca tại ${pending.location} lúc ${pending.checkinTime} (${pending.checkinDate}) chưa được Check-out.`;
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
  const pending = loadJSON(STORAGE_KEYS.PENDING, null);
  document.getElementById("tabCheckin").classList.remove("active");
  document.getElementById("tabCheckout").classList.add("active");
  document.getElementById("checkinForm").classList.add("hidden");
  document.getElementById("checkoutForm").classList.remove("hidden");

  if (pending && pending.location) {
    document.getElementById("coLocation").value = pending.location;
  }
  fillRealtimeInputs();
  renderPendingBanner();
}

function renderPendingBanner() {
  const banner = document.getElementById("activeShiftInfo");
  const pending = loadJSON(STORAGE_KEYS.PENDING, null);
  if (pending) {
    banner.textContent = `Đang có ca mở: ${pending.location} — Vào ca lúc ${pending.checkinTime} ngày ${pending.checkinDate}`;
  } else {
    banner.textContent = "Chưa có ca Check-in nào đang mở. Bạn vẫn có thể nhập giờ Check-out nếu cần.";
  }
}

/* XỬ LÝ ẢNH TỪ THƯ VIỆN */
function previewImage(input, previewId) {
  const file = input.files && input.files[0];
  const container = document.getElementById(previewId);
  if (!file) {
    container.innerHTML = "";
    if (previewId === "ciPreview") tempCheckinPhoto = "";
    if (previewId === "coPreview") tempCheckoutPhoto = "";
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    const dataUrl = e.target.result;
    container.innerHTML = `<img src="${dataUrl}" alt="Ảnh minh chứng" />`;
    if (previewId === "ciPreview") tempCheckinPhoto = dataUrl;
    if (previewId === "coPreview") tempCheckoutPhoto = dataUrl;
  };
  reader.readAsDataURL(file);
}

/* LƯU CHECK-IN */
function handleCheckinSubmit(e) {
  e.preventDefault();
  const pending = loadJSON(STORAGE_KEYS.PENDING, null);
  if (pending) {
    document.getElementById("alertModalText").textContent =
      `Bạn đã Check-in ca ${pending.location} (${pending.checkinDate} ${pending.checkinTime}) nhưng chưa Check-out. Xác nhận để chuyển sang phần Check-out.`;
    document.getElementById("alertModal").classList.remove("hidden");
    return;
  }

  const checkinData = {
    location: document.getElementById("ciLocation").value,
    checkinDate: document.getElementById("ciDate").value,
    checkinTime: document.getElementById("ciTime").value,
    checkinPhoto: tempCheckinPhoto
  };

  saveJSON(STORAGE_KEYS.PENDING, checkinData);
  tempCheckinPhoto = "";
  document.getElementById("ciPhoto").value = "";
  document.getElementById("ciPreview").innerHTML = "";

  alert("Đã lưu Check-in thành công!");
  fillRealtimeInputs();
}

/* LƯU CHECK-OUT */
function handleCheckoutSubmit(e) {
  e.preventDefault();
  const pending = loadJSON(STORAGE_KEYS.PENDING, null);
  const coDate = document.getElementById("coDate").value;
  const coTime = document.getElementById("coTime").value;
  const coLocation = document.getElementById("coLocation").value;

  const shift = {
    id: Date.now().toString(),
    location: pending ? pending.location || coLocation : coLocation,
    checkinDate: pending ? pending.checkinDate : coDate,
    checkinTime: pending ? pending.checkinTime : coTime,
    checkinPhoto: pending ? pending.checkinPhoto : "",
    checkoutDate: coDate,
    checkoutTime: coTime,
    checkoutPhoto: tempCheckoutPhoto,
    multiplier: 1
  };

  const shifts = loadJSON(STORAGE_KEYS.SHIFTS, []);
  shifts.push(shift);
  saveJSON(STORAGE_KEYS.SHIFTS, shifts);
  localStorage.removeItem(STORAGE_KEYS.PENDING);

  tempCheckoutPhoto = "";
  document.getElementById("coPhoto").value = "";
  document.getElementById("coPreview").innerHTML = "";

  alert("Đã lưu Check-out và cập nhật Bảng tính công!");
  switchPage("timesheet");
}

/* BIÊN BẢN */
function handleRecordSubmit(e) {
  e.preventDefault();
  const record = {
    id: Date.now().toString(),
    name: document.getElementById("recName").value.trim(),
    violation: document.getElementById("recViolation").value.trim(),
    datetime: document.getElementById("recDatetime").value,
    fine: Number(document.getElementById("recFine").value) || 0
  };

  const records = loadJSON(STORAGE_KEYS.RECORDS, []);
  records.unshift(record);
  saveJSON(STORAGE_KEYS.RECORDS, records);

  e.target.reset();
  document.getElementById("recDatetime").value = getNowParts().datetimeLocal;
  renderRecords();
}

function renderRecords() {
  const listEl = document.getElementById("recordsList");
  const records = loadJSON(STORAGE_KEYS.RECORDS, []);

  if (!records.length) {
    listEl.innerHTML = `<p class="record-meta">Chưa có biên bản nào.</p>`;
    return;
  }

  listEl.innerHTML = records
    .map(
      (r) => `
      <div class="record-item">
        <div>
          <strong>${escapeHtml(r.name)}</strong> — <span>${escapeHtml(r.violation)}</span>
          <div class="record-meta">Thời gian: ${r.datetime.replace("T", " ")}</div>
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
    // MusicBox: 25k/h thường, sau 02:30 sáng là 30k/h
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
  const shifts = loadJSON(STORAGE_KEYS.SHIFTS, []).filter((s) =>
    (s.checkinDate || "").startsWith(monthVal)
  );
  const records = loadJSON(STORAGE_KEYS.RECORDS, []).filter((r) =>
    (r.datetime || "").startsWith(monthVal)
  );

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
            <td><button class="edit-btn" onclick="openEditModal('${s.id}')">Sửa</button></td>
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

function changeMultiplier(id, value) {
  const shifts = loadJSON(STORAGE_KEYS.SHIFTS, []);
  const target = shifts.find((s) => s.id === id);
  if (target) {
    target.multiplier = Number(value) || 1;
    saveJSON(STORAGE_KEYS.SHIFTS, shifts);
    renderTimesheet();
  }
}

function openEditModal(id) {
  const shifts = loadJSON(STORAGE_KEYS.SHIFTS, []);
  const shift = shifts.find((s) => s.id === id);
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

function saveEditedShift(e) {
  e.preventDefault();
  const id = document.getElementById("editShiftId").value;
  const ciVal = document.getElementById("editCiDatetime").value;
  const coVal = document.getElementById("editCoDatetime").value;
  const [ciDate, ciTime] = ciVal.split("T");
  const [coDate, coTime] = coVal.split("T");

  const shifts = loadJSON(STORAGE_KEYS.SHIFTS, []);
  const shift = shifts.find((s) => s.id === id);
  if (shift) {
    shift.location = document.getElementById("editLocation").value;
    shift.checkinDate = ciDate;
    shift.checkinTime = ciTime;
    shift.checkoutDate = coDate;
    shift.checkoutTime = coTime;
    shift.multiplier = Number(document.getElementById("editMultiplier").value) || 1;
    saveJSON(STORAGE_KEYS.SHIFTS, shifts);
  }

  closeEditModal();
  renderTimesheet();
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
  const shifts = loadJSON(STORAGE_KEYS.SHIFTS, []).filter((s) =>
    (s.checkinDate || "").startsWith(monthVal)
  );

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
  renderPendingBanner();
  document.getElementById("monthFilter").value = getNowParts().month;
  document.getElementById("recDatetime").value = getNowParts().datetimeLocal;
});