// Maruthi Computer Education Center - Full ERP v4 (Fixed Role Visibility & Branch Dashboard Permanently Hidden)
const AVATAR_SVG = "data:image/svg+xml;utf8," + encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='90' height='110' viewBox='0 0 90 110'>
     <rect width='90' height='110' fill='#e2e8f0'/>
     <circle cx='45' cy='38' r='18' fill='#94a3b8'/>
     <path d='M15 95 C15 68, 75 68, 75 95' fill='#94a3b8'/>
   </svg>`
  
);

const DEFAULT_STUDENTS = [];

const DEFAULT_CREDENTIALS = {
  admin: { username: "admin", password: "admin123" },
  staff: { username: "staff", password: "staff123" },
  studentDefaultPassword: "1234",
  branches: [
    { code: "SUB01", name: "Mariyammanahalli Sub Branch", password: "sub123" }
  ]
};

const TAB_LABELS = {
  overview: "Dashboard",
  homeCms: "Home Page Editor (Live)",
  admission: "New Admission Form",
  students: "Students Register",
  attendance: "Attendance Register",
  marks: "Marks & Status Entry",
  bulkStudents: "Bulk Students Upload",
  courses: "Courses & Fees",
  fees: "Fees Status (Wise)",
  expenses: "Expenses Entry",
  idcard: "ID Card (PDF/Print)",
  markscard: "Marks Card",
  certificate: "Certificate",
  examBuilder: "Online Exam Setup (Admin)",
  onlineExam: "Online Exam Login",
  branchTeachers: "Branch Teachers",
  accessControl: "Logins, Logo & Show/Hide",
  settings: "Supabase / Cloud Sync"
};

const DEFAULT_VISIBILITY = {
  subbranch: {
    overview: false, homeCms: false, admission: true, students: true, attendance: true, marks: true,
    courses: true, fees: true, expenses: false, idcard: true, markscard: true, certificate: true,
    examBuilder: true, onlineExam: true, branchTeachers: true, accessControl: false, settings: true
  },
  staff: {
    overview: true, homeCms: false, admission: false, students: true, attendance: true, marks: true,
    courses: false, fees: false, expenses: false, idcard: true, markscard: true, certificate: false,
    examBuilder: false, onlineExam: true, branchTeachers: false, accessControl: false, settings: false
  },
  student: {
    overview: true, homeCms: false, admission: false, students: false, attendance: false, marks: false,
    courses: false, fees: false, expenses: false, idcard: true, markscard: true, certificate: true,
    examBuilder: false, onlineExam: true, branchTeachers: false, accessControl: false, settings: false
  }
};

function mergeVisibility(saved) {
  const out = {
    subbranch: Object.assign({}, DEFAULT_VISIBILITY.subbranch, (saved && saved.subbranch) || {}),
    staff: Object.assign({}, DEFAULT_VISIBILITY.staff, (saved && saved.staff) || {}),
    student: Object.assign({}, DEFAULT_VISIBILITY.student, (saved && saved.student) || {})
  };
  // Permanently hide Dashboard (overview) for Branch (SUBBRANCH)
  out.subbranch.overview = false;
  return out;
}

const DEFAULT_EXAM = {
  title: "Tally Prime & Office Objective Test",
  date: new Date().toISOString().slice(0, 10),
  durationMin: 15,
  marksPerQ: 2,
  active: true,
  questions: [
    { id: 1, q: "Which shortcut saves a voucher in Tally Prime? / Tally ನಲ್ಲಿ Save shortcut ಯಾವುದು?", A: "Ctrl+A", B: "Ctrl+S", C: "Alt+S", D: "Ctrl+P", ans: "A" },
    { id: 2, q: "Which file extension is used for MS Excel workbook?", A: ".docx", B: ".pptx", C: ".xlsx", D: ".txt", ans: "C" }
  ]
};

let students = JSON.parse(localStorage.getItem("mcec_v4_students")) || JSON.parse(localStorage.getItem("mcec_v3_students")) || DEFAULT_STUDENTS;
let attendance = JSON.parse(localStorage.getItem("mcec_v4_attendance")) || JSON.parse(localStorage.getItem("mcec_v3_attendance")) || {};
let visibility = mergeVisibility(JSON.parse(localStorage.getItem("mcec_v4_visibility")) || JSON.parse(localStorage.getItem("mcec_v3_visibility")) || {});
let examConfig = JSON.parse(localStorage.getItem("mcec_v4_exam")) || JSON.parse(localStorage.getItem("mcec_v3_exam")) || DEFAULT_EXAM;
let examResults = JSON.parse(localStorage.getItem("mcec_v4_exam_results")) || JSON.parse(localStorage.getItem("mcec_v3_exam_results")) || [];
let examLocks = JSON.parse(localStorage.getItem("mcec_v4_exam_locks")) || {};
let credentials = JSON.parse(localStorage.getItem("mcec_v4_credentials")) || DEFAULT_CREDENTIALS;
let customLogo = localStorage.getItem("mcec_v4_logo") || localStorage.getItem("mcec_v3_logo") || (window.MCEC_CONFIG && window.MCEC_CONFIG.DEFAULT_LOGO_DATA_URI) || "assets/logo.jpg";

let currentUser = null;
let supabaseClient = null;
let examTimerInterval = null;
let examSecondsLeft = 0;
let activeExamStudent = null;
let activeExamScope = "home";
let activeExamDate = "";

// ---------- Role-based Student Visibility Helper ----------
function getVisibleStudentsForCurrentUser() {
  if (!currentUser) return students;
  if (currentUser.role === "subbranch") {
    const myBranch = String(currentUser.branchCode || "").trim().toUpperCase();
    return students.filter(s => String(s.branch || "Main").trim().toUpperCase() === myBranch);
  }
  if (currentUser.role === "student") {
    return students.filter(s => String(s.regNo || "").trim().toLowerCase() === String(currentUser.regNo || "").trim().toLowerCase());
  }
  return students;
}


function initSupabase() {
  const savedUrl = localStorage.getItem("mcec_sb_url") || (window.MCEC_CONFIG && window.MCEC_CONFIG.SUPABASE_URL) || "";
  const savedKey = localStorage.getItem("mcec_sb_key") || (window.MCEC_CONFIG && window.MCEC_CONFIG.SUPABASE_ANON_KEY) || "";
  if (savedUrl && savedKey && window.supabase) {
    supabaseClient = window.supabase.createClient(savedUrl, savedKey);
  }
}
initSupabase();

function applyLogoEverywhere() {
  ["navLogo", "idLogo", "mcLogo", "certLogo", "adminLogoPreview"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.src = customLogo || "assets/logo.jpg";
  });
}

async function previewAdminLogo(input) {
  const dataUrl = await fileToDataUrl(input);
  if (dataUrl) {
    const prev = document.getElementById("adminLogoPreview");
    if (prev) prev.src = dataUrl;
  }
}
applyLogoEverywhere();

function saveLocal() {
  visibility.subbranch.overview = false;
  localStorage.setItem("mcec_v4_students", JSON.stringify(students));
  localStorage.setItem("mcec_v4_attendance", JSON.stringify(attendance));
  localStorage.setItem("mcec_v4_visibility", JSON.stringify(visibility));
  localStorage.setItem("mcec_v4_exam", JSON.stringify(examConfig));
  localStorage.setItem("mcec_v4_exam_results", JSON.stringify(examResults));
  localStorage.setItem("mcec_v4_exam_locks", JSON.stringify(examLocks));
  localStorage.setItem("mcec_v4_credentials", JSON.stringify(credentials));
}

function fileToDataUrl(fileInput) {
  return new Promise(resolve => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return resolve("");
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
}

function calcGrade(m) {
  const total = Number(m.sub1 || 0) + Number(m.sub2 || 0) + Number(m.sub3 || 0) + Number(m.sub4 || 0);
  const pct = total / 4;
  let grade = "C";
  if (pct >= 85) grade = "A+";
  else if (pct >= 70) grade = "A";
  else if (pct >= 55) grade = "B";
  else if (pct < 35) grade = "FAIL";
  return { total, pct: pct.toFixed(1), grade };
}

function makeQr(elId, text) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.innerHTML = "";
  if (window.QRCode) new QRCode(el, { text, width: 64, height: 64 });
}

// ---------- Public Verification ----------
function verifyCertificateOnline() {
  const reg = document.getElementById("verifyRegInput").value.trim().toLowerCase();
  const box = document.getElementById("verifyResult");
  box.classList.remove("hidden");
  const s = students.find(x => x.regNo.toLowerCase() === reg);
  if (!s) {
    box.innerHTML = `<div class="verify-fail"><b>No record found</b> for Registration Number "${reg}".</div>`;
    return;
  }
  const { total, pct, grade } = calcGrade(s.marks || {});
  box.innerHTML = `<div class="verify-ok">
    <h3 style="color:#065f46;margin-bottom:8px;">&#10004; Verified Student Record</h3>
    <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;">
      <img src="${s.photo || AVATAR_SVG}" class="doc-photo" />
      <div style="line-height:1.7;">
        <p><b>Name:</b> ${s.name} (S/o, D/o ${s.fatherName || "-"})</p>
        <p><b>Reg No:</b> ${s.regNo} | <b>Course:</b> ${s.course}</p>
        <p><b>Course Status:</b> ${s.courseStatus} | <b>Exam Status:</b> ${s.examStatus}</p>
        <p><b>Marks Card:</b> ${s.marksCardStatus} | <b>Result:</b> ${total}/400 (${pct}% - Grade ${grade})</p>
      </div>
    </div>
  </div>`;
}

// ---------- Login / Logout (Dynamic Credentials) ----------
function openLoginModal() { document.getElementById("loginModal").classList.remove("hidden"); }
function closeLoginModal() { document.getElementById("loginModal").classList.add("hidden"); }

function getFirstAllowedTabForCurrentUser() {
  if (!currentUser) return "overview";
  if (currentUser.role === "admin") return "overview";
  const btns = Array.from(document.querySelectorAll(".side-btn"));
  for (const btn of btns) {
    const tab = btn.dataset.tab;
    if (currentUser.role === "subbranch" && tab === "overview") continue;
    if (visibility[currentUser.role] && visibility[currentUser.role][tab]) {
      return tab;
    }
  }
  return currentUser.role === "subbranch" ? "admission" : "onlineExam";
}

function handleLogin(e) {
  e.preventDefault();
  const role = document.getElementById("loginRole").value;
  const user = document.getElementById("loginUser").value.trim();
  const pass = document.getElementById("loginPass").value.trim();

  if (role === "admin" && user.toLowerCase() === (credentials.admin.username || "admin").toLowerCase() && pass === credentials.admin.password) {
    currentUser = { role: "admin", name: "Admin (Head Office)" };
  } else if (role === "subbranch") {
    const br = (credentials.branches || []).find(b => b.code.toLowerCase() === user.toLowerCase() && b.password === pass);
    if (!br) return alert("Invalid Branch ID or Password!");
    currentUser = { role: "subbranch", name: `Branch (${br.name || br.code})`, branchCode: br.code };
  } else if (role === "staff" && user.toLowerCase() === (credentials.staff.username || "staff").toLowerCase() && pass === credentials.staff.password) {
    currentUser = { role: "staff", name: "Teacher / Trainer" };
  } else if (role === "student") {
    const st = students.find(s => s.regNo.toLowerCase() === user.toLowerCase());
    const expectedPass = (st && st.customPassword) ? st.customPassword : (credentials.studentDefaultPassword || "1234");
    if (!st || pass !== expectedPass) return alert("Invalid Student Reg No or Password!");
    currentUser = { role: "student", name: st.name, regNo: st.regNo };
  } else {
    return alert("Invalid credentials!");
  }

  closeLoginModal();
  document.getElementById("publicSite").classList.add("hidden");
  document.getElementById("publicNav").classList.add("hidden");
  document.getElementById("erpNav").classList.remove("hidden");
  document.getElementById("erpDashboard").classList.remove("hidden");
  document.getElementById("userBadge").textContent = `${currentUser.name} (${currentUser.role.toUpperCase()})`;

  visibility.subbranch.overview = false;
  applyRoleSidebarVisibility();
  document.getElementById("attDate").valueAsDate = new Date();
  document.getElementById("admDate").valueAsDate = new Date();
  const admBranchEl = document.getElementById("admBranch");
  if (admBranchEl) {
    if (currentUser.role === "subbranch") {
      admBranchEl.value = currentUser.branchCode || "";
      admBranchEl.readOnly = true;
    } else {
      admBranchEl.readOnly = false;
    }
  }
  document.getElementById("sbUrl").value = localStorage.getItem("mcec_sb_url") || "";
  document.getElementById("sbKey").value = localStorage.getItem("mcec_sb_key") || "";
  loadExamBuilderForm();
  renderExamLocksTable();
  loadCredentialsForm();
  renderVisibilityMatrix();
  renderAll();
  const initialTab = getFirstAllowedTabForCurrentUser();
  showTab(initialTab, document.querySelector(`.side-btn[data-tab=${initialTab}]`));
}

function isTabAllowedForUser(role, tab) {
  if (!role || !tab) return false;
  if (role === "admin") return true;
  if (role === "subbranch" && tab === "overview") return false;
  const merged = mergeVisibility(visibility);
  return Boolean(merged[role] && merged[role][tab]);
}

function applyRoleSidebarVisibility() {
  if (!currentUser) return;
  visibility = mergeVisibility(visibility);
  document.querySelectorAll(".side-btn").forEach(btn => {
    const tab = btn.dataset.tab;
    const allowed = isTabAllowedForUser(currentUser.role, tab);
    btn.classList.toggle("hidden", !allowed);
  });
}

function logout() {
  clearInterval(examTimerInterval);
  currentUser = null;
  document.getElementById("erpDashboard").classList.add("hidden");
  document.getElementById("erpNav").classList.add("hidden");
  document.getElementById("publicSite").classList.remove("hidden");
  document.getElementById("publicNav").classList.remove("hidden");
}

function showTab(tabId, btn) {
  if (currentUser && !isTabAllowedForUser(currentUser.role, tabId)) {
    tabId = getFirstAllowedTabForCurrentUser();
    btn = document.querySelector(`.side-btn[data-tab=${tabId}]`);
  }
  document.querySelectorAll(".tab-pane").forEach(t => t.classList.add("hidden"));
  const target = document.getElementById("tab-" + tabId);
  if (target) target.classList.remove("hidden");
  document.querySelectorAll(".side-btn").forEach(b => b.classList.remove("active"));
  if (!btn) btn = document.querySelector(`.side-btn[data-tab=${tabId}]`);
  if (btn) btn.classList.add("active");
}

function jumpTab(tabId) {
  const btn = document.querySelector(`.side-btn[data-tab=${tabId}]`);
  showTab(tabId, btn);
}

function renderAll() {
  renderStats();
  renderStudents();
  renderAttendance();
  renderFees();
  populateSelects();
}

function renderStats() {
  const visibleStudents = getVisibleStudentsForCurrentUser();
  const totalCollected = visibleStudents.reduce((s, x) => s + Number(x.paidFee || 0), 0);
  const totalFees = visibleStudents.reduce((s, x) => s + Number(x.totalFee || 0), 0);
  const completed = visibleStudents.filter(x => x.courseStatus === "Completed").length;
  const issued = visibleStudents.filter(x => x.marksCardStatus === "Issued").length;
  const today = document.getElementById("attDate").value || new Date().toISOString().slice(0, 10);
  const todayRec = attendance[today] || {};
  const presentToday = visibleStudents.filter(s => todayRec[s.regNo] === "P").length;

  document.getElementById("statStudents").textContent = visibleStudents.length;
  document.getElementById("statCompleted").textContent = completed;
  document.getElementById("statCollected").textContent = "₹" + totalCollected.toLocaleString("en-IN");
  document.getElementById("statPending").textContent = "₹" + (totalFees - totalCollected).toLocaleString("en-IN");
  document.getElementById("statIssued").textContent = issued;
  document.getElementById("statPresent").textContent = presentToday;
}

// ---------- Admission ----------
async function submitAdmission(e) {
  e.preventDefault();
  const photo = await fileToDataUrl(document.getElementById("admPhoto"));
  const docId = await fileToDataUrl(document.getElementById("admDocId"));
  const docEdu = await fileToDataUrl(document.getElementById("admDocEdu"));

  const newStudent = {
    regNo: document.getElementById("admReg").value.trim(),
    name: document.getElementById("admName").value.trim(),
    fatherName: document.getElementById("admFather").value.trim(),
    motherName: document.getElementById("admMother").value.trim(),
    dob: document.getElementById("admDob").value,
    gender: document.getElementById("admGender").value,
    phone: document.getElementById("admPhone").value.trim(),
    email: document.getElementById("admEmail").value.trim(),
    qualification: document.getElementById("admQual").value.trim(),
    aadhaar: document.getElementById("admAadhaar").value.trim(),
    branch: (currentUser && currentUser.role === "subbranch") ? (currentUser.branchCode || "SUB01").trim() : (document.getElementById("admBranch").value.trim() || "Main"),
    address: document.getElementById("admAddress").value.trim(),
    course: document.getElementById("admCourse").value,
    batch: document.getElementById("admBatch").value.trim() || "Regular",
    admissionDate: document.getElementById("admDate").value,
    totalFee: Number(document.getElementById("admFee").value),
    paidFee: Number(document.getElementById("admPaid").value || 0),
    examStatus: "Not Appeared",
    courseStatus: "Pursuing",
    marksCardStatus: "Not Issued",
    issueDate: "", customPassword: "",
    marks: { sub1: 0, sub2: 0, sub3: 0, sub4: 0 },
    photo, docId, docEdu
  };

  students.push(newStudent);
  saveLocal();
  if (supabaseClient) {
    await supabaseClient.from("students").upsert({
      reg_no: newStudent.regNo, name: newStudent.name, father_name: newStudent.fatherName,
      course: newStudent.course, phone: newStudent.phone, total_fee: newStudent.totalFee,
      paid_fee: newStudent.paidFee, exam_status: newStudent.examStatus,
      course_status: newStudent.courseStatus, marks_card_status: newStudent.marksCardStatus,
      data_json: newStudent
    });
  }
  e.target.reset();
  renderAll();
  document.getElementById("idStudentSelect").value = newStudent.regNo;
  renderIdCard();
  jumpTab("idcard");
  alert("Admission completed! Standard ID Card generated.");
}

// ---------- Students Register ----------
function renderStudents() {
  const q = (document.getElementById("studentSearch").value || "").toLowerCase();
  const stFilter = document.getElementById("statusFilter").value;
  const tbody = document.getElementById("studentTableBody");
  const isAdmin = currentUser && currentUser.role === "admin";
  tbody.innerHTML = "";

  getVisibleStudentsForCurrentUser().filter(s => {
    const matchQ = !q || s.name.toLowerCase().includes(q) || s.regNo.toLowerCase().includes(q) ||
                   s.phone.toLowerCase().includes(q) || s.course.toLowerCase().includes(q);
    const matchSt = !stFilter || s.courseStatus === stFilter;
    return matchQ && matchSt;
  }).forEach(s => {
    const cClass = s.courseStatus === "Completed" ? "pill-green" : (s.courseStatus === "Not Attended" ? "pill-red" : "pill-amber");
    const mClass = s.marksCardStatus === "Issued" ? "pill-green" : "pill-amber";
    const docsHtml = (s.docId ? `<a href="${s.docId}" download="${s.regNo}_ID">ID</a> ` : "") +
                     (s.docEdu ? `<a href="${s.docEdu}" download="${s.regNo}_Edu">Edu</a>` : "");
    const adminBtns = isAdmin
      ? `<button class="btn-primary btn-sm" onclick="openEditStudentModal('${escapeHtml(s.regNo)}')">Edit</button>
         <button class="btn-danger btn-sm" onclick="deleteStudent('${escapeHtml(s.regNo)}')">Del</button>`
      : "";
    tbody.innerHTML += `<tr>
      <td><img src="${s.photo || AVATAR_SVG}" class="thumb" /></td>
      <td><b>${s.regNo}</b><br><small>${s.branch || "Main"}</small></td>
      <td>${s.name}<br><small style="color:#64748b">${s.fatherName || ""}</small></td>
      <td>${s.course}<br><small>${s.batch || ""}</small></td>
      <td>${s.phone}</td>
      <td>${s.examStatus}</td>
      <td><span class="pill ${cClass}">${s.courseStatus}</span></td>
      <td><span class="pill ${mClass}">${s.marksCardStatus}</span></td>
      <td>${docsHtml || "-"}</td>
      <td style="white-space:nowrap;">
        <button class="btn-secondary btn-sm" onclick="openIdFor('${escapeHtml(s.regNo)}')">ID</button>
        ${adminBtns}
      </td>
    </tr>`;
  });
}

// ---------- Admin Edit Student Modal ----------
function openEditStudentModal(regNo) {
  if (!currentUser || currentUser.role !== "admin") return alert("Only Admin can edit students.");
  const s = students.find(x => String(x.regNo).toLowerCase() === String(regNo).toLowerCase());
  if (!s) return alert("Student not found.");
  document.getElementById("editStuOrigRegNo").value = s.regNo;
  document.getElementById("editStuRegNo").value = s.regNo;
  document.getElementById("editStuName").value = s.name || "";
  document.getElementById("editStuFather").value = s.fatherName || "";
  document.getElementById("editStuMother").value = s.motherName || "";
  document.getElementById("editStuDob").value = s.dob || "";
  document.getElementById("editStuGender").value = s.gender || "Male";
  document.getElementById("editStuPhone").value = s.phone || "";
  document.getElementById("editStuEmail").value = s.email || "";
  document.getElementById("editStuQual").value = s.qualification || "";
  document.getElementById("editStuBranch").value = s.branch || "Main";
  document.getElementById("editStuCourse").value = s.course || "";
  document.getElementById("editStuBatch").value = s.batch || "Regular";
  document.getElementById("editStuFee").value = Number(s.totalFee || 0);
  document.getElementById("editStuPaid").value = Number(s.paidFee || 0);
  document.getElementById("editStuExamStatus").value = s.examStatus || "Not Appeared";
  document.getElementById("editStuCourseStatus").value = s.courseStatus || "Pursuing";
  document.getElementById("editStuCardStatus").value = s.marksCardStatus || "Not Issued";
  document.getElementById("editStuAddress").value = s.address || "";
  window.editStuPhotoDataUrl = s.photo || "";
  const photoPrev = document.getElementById("editStuPhotoPreview");
  if (photoPrev) photoPrev.src = s.photo || AVATAR_SVG;
  const photoInput = document.getElementById("editStuPhoto");
  if (photoInput) photoInput.value = "";
  document.getElementById("editStudentModal").classList.remove("hidden");
}

async function previewEditStudentPhoto(input) {
  const dataUrl = await fileToDataUrl(input);
  if (!dataUrl) return;
  window.editStuPhotoDataUrl = dataUrl;
  const photoPrev = document.getElementById("editStuPhotoPreview");
  if (photoPrev) photoPrev.src = dataUrl;
}

function clearEditStudentPhoto() {
  window.editStuPhotoDataUrl = "";
  const photoPrev = document.getElementById("editStuPhotoPreview");
  if (photoPrev) photoPrev.src = AVATAR_SVG;
  const photoInput = document.getElementById("editStuPhoto");
  if (photoInput) photoInput.value = "";
}

function closeEditStudentModal() {
  const m = document.getElementById("editStudentModal");
  if (m) m.classList.add("hidden");
}

async function saveEditedStudent(e) {
  e.preventDefault();
  if (!currentUser || currentUser.role !== "admin") return alert("Only Admin can edit students.");
  const origReg = document.getElementById("editStuOrigRegNo").value;
  const s = students.find(x => String(x.regNo).toLowerCase() === String(origReg).toLowerCase());
  if (!s) return;

  s.name = document.getElementById("editStuName").value.trim();
  s.fatherName = document.getElementById("editStuFather").value.trim();
  s.motherName = document.getElementById("editStuMother").value.trim();
  s.dob = document.getElementById("editStuDob").value;
  s.gender = document.getElementById("editStuGender").value;
  s.phone = document.getElementById("editStuPhone").value.trim();
  s.email = document.getElementById("editStuEmail").value.trim();
  s.qualification = document.getElementById("editStuQual").value.trim();
  s.branch = document.getElementById("editStuBranch").value.trim() || "Main";
  s.course = document.getElementById("editStuCourse").value.trim();
  s.batch = document.getElementById("editStuBatch").value.trim() || "Regular";
  s.totalFee = Math.max(0, Number(document.getElementById("editStuFee").value || 0));
  s.paidFee = Math.max(0, Number(document.getElementById("editStuPaid").value || 0));
  s.examStatus = document.getElementById("editStuExamStatus").value;
  s.courseStatus = document.getElementById("editStuCourseStatus").value;
  s.marksCardStatus = document.getElementById("editStuCardStatus").value;
  s.address = document.getElementById("editStuAddress").value.trim();
  const editPhotoInput = document.getElementById("editStuPhoto");
  if (editPhotoInput && editPhotoInput.files && editPhotoInput.files[0]) {
    s.photo = await fileToDataUrl(editPhotoInput);
  } else {
    s.photo = window.editStuPhotoDataUrl || "";
  }

  saveLocal();
  const sb = (typeof getActiveSupabase === "function") ? getActiveSupabase() : supabaseClient;
  if (sb) {
    try {
      await sb.from("students").upsert({
        reg_no: s.regNo, name: s.name, father_name: s.fatherName,
        course: s.course, phone: s.phone, total_fee: s.totalFee,
        paid_fee: s.paidFee, exam_status: s.examStatus,
        course_status: s.courseStatus, marks_card_status: s.marksCardStatus,
        data_json: s
      });
    } catch (err) {
      console.error("Supabase edit student error:", err);
    }
  }
  closeEditStudentModal();
  renderAll();
  alert(`Student ${s.name} (${s.regNo}) updated!`);
}

function openIdFor(regNo) {
  document.getElementById("idStudentSelect").value = regNo;
  renderIdCard();
  jumpTab("idcard");
}

function deleteStudent(regNo) {
  if (!confirm("Delete student " + regNo + "?")) return;
  students = students.filter(s => s.regNo !== regNo);
  saveLocal();
  renderAll();
}

// ---------- Attendance ----------
function renderAttendance() {
  const date = document.getElementById("attDate").value || new Date().toISOString().slice(0, 10);
  const rec = attendance[date] || {};
  const tbody = document.getElementById("attendanceTableBody");
  tbody.innerHTML = "";
  getVisibleStudentsForCurrentUser().forEach(s => {
    const st = rec[s.regNo] || "P";
    const totalP = Object.values(attendance).filter(day => day[s.regNo] === "P").length;
    tbody.innerHTML += `<tr>
      <td><img src="${s.photo || AVATAR_SVG}" class="thumb" /></td>
      <td>${s.regNo}</td><td>${s.name}</td><td>${s.course}</td>
      <td>
        <select data-reg="${s.regNo}" class="att-select">
          <option value="P" ${st === "P" ? "selected" : ""}>Present</option>
          <option value="A" ${st === "A" ? "selected" : ""}>Absent</option>
        </select>
      </td>
      <td><b>${totalP}</b> days</td>
    </tr>`;
  });
}

function saveAttendance() {
  const date = document.getElementById("attDate").value || new Date().toISOString().slice(0, 10);
  attendance[date] = {};
  document.querySelectorAll(".att-select").forEach(sel => { attendance[date][sel.dataset.reg] = sel.value; });
  saveLocal();
  renderStats();
  renderAttendance();
  alert("Attendance saved for " + date);
}

// ---------- Marks & Status ----------
function loadStudentMarks() {
  const reg = document.getElementById("marksStudentSelect").value;
  const s = students.find(x => x.regNo === reg);
  if (!s) return;
  document.getElementById("mExamStatus").value = s.examStatus || "Not Appeared";
  document.getElementById("mCourseStatus").value = s.courseStatus || "Pursuing";
  document.getElementById("mCardStatus").value = s.marksCardStatus || "Not Issued";
  document.getElementById("mIssueDate").value = s.issueDate || "";
  document.getElementById("mSub1").value = (s.marks && s.marks.sub1) || 0;
  document.getElementById("mSub2").value = (s.marks && s.marks.sub2) || 0;
  document.getElementById("mSub3").value = (s.marks && s.marks.sub3) || 0;
  document.getElementById("mSub4").value = (s.marks && s.marks.sub4) || 0;
}

function saveMarksAndStatus(e) {
  e.preventDefault();
  const reg = document.getElementById("marksStudentSelect").value;
  const s = students.find(x => x.regNo === reg);
  if (!s) return;
  s.examStatus = document.getElementById("mExamStatus").value;
  s.courseStatus = document.getElementById("mCourseStatus").value;
  s.marksCardStatus = document.getElementById("mCardStatus").value;
  s.issueDate = document.getElementById("mIssueDate").value;
  s.marks = {
    sub1: Number(document.getElementById("mSub1").value),
    sub2: Number(document.getElementById("mSub2").value),
    sub3: Number(document.getElementById("mSub3").value),
    sub4: Number(document.getElementById("mSub4").value)
  };
  saveLocal();
  renderAll();
  alert("Marks and Status updated for " + s.name);
}

// ---------- Fees ----------
function renderFees() {
  const q = (document.getElementById("feeSearch").value || "").toLowerCase();
  const tbody = document.getElementById("feeTableBody");
  tbody.innerHTML = "";
  students.filter(s => !q || s.name.toLowerCase().includes(q) || s.regNo.toLowerCase().includes(q))
    .forEach(s => {
      const bal = s.totalFee - s.paidFee;
      const st = bal <= 0 ? "Paid" : (s.paidFee > 0 ? "Partial" : "Pending");
      const cls = bal <= 0 ? "pill-green" : (s.paidFee > 0 ? "pill-amber" : "pill-red");
      tbody.innerHTML += `<tr>
        <td>${s.regNo}</td><td>${s.name}</td><td>${s.course}</td>
        <td>₹${s.totalFee}</td><td>₹${s.paidFee}</td><td>₹${bal}</td>
        <td><span class="pill ${cls}">${st}</span></td>
        <td><button class="btn-primary btn-sm" onclick="payFee('${s.regNo}')">Pay</button></td>
      </tr>`;
    });
}

function payFee(regNo) {
  const s = students.find(x => x.regNo === regNo);
  const amt = Number(prompt("Enter payment amount (₹) for " + s.name + ":"));
  if (!amt || amt <= 0) return;
  s.paidFee += amt;
  saveLocal();
  renderAll();
}

// ---------- Selects & Cards ----------
function populateSelects() {
  const list = getVisibleStudentsForCurrentUser();
  const opts = list.map(s => `<option value="${s.regNo}">${s.regNo} - ${s.name}</option>`).join("");
  ["marksStudentSelect", "idStudentSelect", "mcStudentSelect", "certStudentSelect", "credStudentSelect"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = opts;
  });
  loadStudentMarks();
  loadStudentPassInput();
  renderIdCard();
  renderMarksCard();
  renderCertificate();
}

function toggleIdOrientation() {
  const orient = document.getElementById("idOrientation").value;
  const card = document.getElementById("idCardPreview");
  card.classList.toggle("id-landscape", orient === "landscape");
  card.classList.toggle("id-portrait", orient === "portrait");
}

function renderIdCard() {
  const reg = document.getElementById("idStudentSelect").value;
  const s = students.find(x => x.regNo === reg);
  if (!s) return;
  document.getElementById("idPhoto").src = s.photo || AVATAR_SVG;
  document.getElementById("idName").textContent = s.name;
  document.getElementById("idReg").textContent = s.regNo;
  document.getElementById("idCourse").textContent = s.course;
  document.getElementById("idBatch").textContent = s.batch || "Regular";
  document.getElementById("idPhone").textContent = s.phone;
  document.getElementById("idDob").textContent = s.dob || "-";
  makeQr("idQr", `MCEC|${s.regNo}|${s.name}|${s.course}`);
}

async function downloadIdCardPDF() {
  const card = document.getElementById("idCardPreview");
  const orient = document.getElementById("idOrientation").value;
  const reg = document.getElementById("idStudentSelect").value || "student";
  if (!window.html2canvas || !window.jspdf) return alert("PDF libraries not loaded. Use Direct Print.");
  const canvas = await html2canvas(card, { scale: 3, useCORS: true });
  const imgData = canvas.toDataURL("image/png");
  const { jsPDF } = window.jspdf;
  const format = orient === "portrait" ? [54, 85.6] : [85.6, 54];
  const pdf = new jsPDF({ orientation: orient, unit: "mm", format });
  pdf.addImage(imgData, "PNG", 0, 0, format[0], format[1]);
  pdf.save(`ID_Card_${reg}.pdf`);
}

function renderMarksCard() {
  const reg = document.getElementById("mcStudentSelect").value;
  const s = students.find(x => x.regNo === reg);
  if (!s) return;
  const m = s.marks || { sub1: 0, sub2: 0, sub3: 0, sub4: 0 };
  const { total, pct, grade } = calcGrade(m);
  document.getElementById("mcPhoto").src = s.photo || AVATAR_SVG;
  document.getElementById("mcName").textContent = s.name;
  document.getElementById("mcFather").textContent = s.fatherName || "-";
  document.getElementById("mcReg").textContent = s.regNo;
  document.getElementById("mcCourse").textContent = s.course;
  document.getElementById("mcTableBody").innerHTML = `
    <tr><td>Fundamentals & Operating System</td><td>100</td><td>${m.sub1}</td></tr>
    <tr><td>MS Office / Tally Prime / DTP</td><td>100</td><td>${m.sub2}</td></tr>
    <tr><td>Practical Lab Examination</td><td>100</td><td>${m.sub3}</td></tr>
    <tr><td>Internet, Viva & Project</td><td>100</td><td>${m.sub4}</td></tr>
    <tr><th>Total</th><th>400</th><th>${total}</th></tr>`;
  document.getElementById("mcPct").textContent = pct + "%";
  document.getElementById("mcGrade").textContent = grade;
  makeQr("mcQr", `MCEC-MARKS|${s.regNo}|${total}/400|${grade}`);
}

function renderCertificate() {
  const reg = document.getElementById("certStudentSelect").value;
  const s = students.find(x => x.regNo === reg);
  if (!s) return;
  const { pct, grade } = calcGrade(s.marks || {});
  document.getElementById("certPhoto").src = s.photo || AVATAR_SVG;
  document.getElementById("certName").textContent = s.name;
  document.getElementById("certFather").textContent = s.fatherName || "-";
  document.getElementById("certReg").textContent = s.regNo;
  document.getElementById("certCourse").textContent = s.course;
  document.getElementById("certPct").textContent = pct + "%";
  document.getElementById("certGrade").textContent = grade;
  document.getElementById("certStatus").textContent = s.courseStatus;
  document.getElementById("certDate").textContent = s.issueDate || new Date().toLocaleDateString("en-IN");
  makeQr("certQr", `MCEC-CERT|${s.regNo}|${s.name}|${s.course}|${grade}`);
}

// ---------- Kannada / Nudi Helper ----------
function toggleNudiHelper() {
  document.getElementById("nudiHelperBox").classList.toggle("hidden");
}

function transliterateKannadaPhonetic(str) {
  const map = [
    ["ksha", "ಕ್ಷ"], ["gnya", "ಜ್ಞ"], ["chha", "ಛ"], ["jha", "ಝ"], ["tha", "ಥ"], ["dha", "ಧ"],
    ["kh", "ಖ"], ["gh", "ಘ"], ["ch", "ಚ"], ["jh", "ಝ"], ["th", "ಠ"], ["dh", "ಢ"], ["ph", "ಫ"], ["bh", "ಭ"],
    ["ka", "ಕ"], ["ga", "ಗ"], ["cha", "ಚ"], ["ja", "ಜ"], ["ta", "ಟ"], ["da", "ಡ"], ["na", "ನ"], ["pa", "ಪ"],
    ["ba", "ಬ"], ["ma", "ಮ"], ["ya", "ಯ"], ["ra", "ರ"], ["la", "ಲ"], ["va", "ವ"], ["wa", "ವ"], ["sha", "ಶ"],
    ["sa", "ಸ"], ["ha", "ಹ"], ["lla", "ಳ"],
    ["a", "ಅ"], ["aa", "ಆ"], ["i", "ಇ"], ["ee", "ಈ"], ["u", "ಉ"], ["oo", "ಊ"], ["e", "ಎ"], ["ai", "ಐ"], ["o", "ಒ"], ["au", "ಔ"]
  ];
  let out = str.toLowerCase();
  for (const [k, v] of map) out = out.split(k).join(v);
  return out;
}

function previewNudiDraft() {
  const mode = document.getElementById("nudiMode").value;
  const val = document.getElementById("nudiDraft").value;
  const converted = mode === "phonetic" ? transliterateKannadaPhonetic(val) : val;
  document.getElementById("nudiPreview").textContent = converted || "-";
}

function insertNudiDraft() {
  const targetId = document.getElementById("nudiTarget").value;
  const txt = document.getElementById("nudiPreview").textContent;
  if (!txt || txt === "-") return alert("Type Kannada / Nudi text first.");
  const el = document.getElementById(targetId);
  el.value = (el.value ? el.value + " " : "") + txt;
  el.focus();
}

// ---------- Admin Online Exam Builder ----------
function loadExamBuilderForm() {
  document.getElementById("exTitle").value = examConfig.title;
  document.getElementById("exDate").value = examConfig.date;
  document.getElementById("exDuration").value = examConfig.durationMin;
  document.getElementById("exMarksPerQ").value = examConfig.marksPerQ;
  document.getElementById("exActive").value = String(examConfig.active);
  renderExamQuestionsTable();
}

function saveExamSettings() {
  examConfig.title = document.getElementById("exTitle").value.trim() || "Objective Exam";
  examConfig.date = document.getElementById("exDate").value;
  examConfig.durationMin = Math.max(1, Number(document.getElementById("exDuration").value || 15));
  examConfig.marksPerQ = Math.max(1, Number(document.getElementById("exMarksPerQ").value || 2));
  examConfig.active = document.getElementById("exActive").value === "true";
  saveLocal();
  alert("Exam schedule, timer & marks settings saved!");
}

function addExamQuestion() {
  const q = document.getElementById("qText").value.trim();
  const A = document.getElementById("qOptA").value.trim();
  const B = document.getElementById("qOptB").value.trim();
  const C = document.getElementById("qOptC").value.trim();
  const D = document.getElementById("qOptD").value.trim();
  const ans = document.getElementById("qAns").value;
  if (!q || !A || !B || !C || !D) return alert("Fill question and all 4 options.");
  examConfig.questions.push({ id: Date.now(), q, A, B, C, D, ans });
  saveLocal();
  ["qText", "qOptA", "qOptB", "qOptC", "qOptD"].forEach(id => document.getElementById(id).value = "");
  renderExamQuestionsTable();
}

function deleteExamQuestion(id) {
  examConfig.questions = examConfig.questions.filter(x => x.id !== id);
  saveLocal();
  renderExamQuestionsTable();
}

function escapeHtml(str) {
  return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function renderExamQuestionsTable() {
  const tbody = document.getElementById("examQuestionsBody");
  tbody.innerHTML = examConfig.questions.map((item, i) => `
    <tr>
      <td>${i + 1}</td>
      <td class="kn-text"><b>${escapeHtml(item.q)}</b></td>
      <td class="kn-text">A) ${escapeHtml(item.A)} | B) ${escapeHtml(item.B)} | C) ${escapeHtml(item.C)} | D) ${escapeHtml(item.D)}</td>
      <td><span class="pill pill-green">${item.ans}</span></td>
      <td><button class="btn-danger" onclick="deleteExamQuestion(${item.id})">Del</button></td>
    </tr>
  `).join("");
}

function printQuestionPaper() {
  const w = window.open("", "_blank");
  const qs = examConfig.questions.map((item, i) => `
    <div style="margin-bottom:14px;">
      <p><b>Q${i + 1}. ${escapeHtml(item.q)}</b> (${examConfig.marksPerQ} Marks)</p>
      <p>A) ${escapeHtml(item.A)} &nbsp;&nbsp; B) ${escapeHtml(item.B)} &nbsp;&nbsp; C) ${escapeHtml(item.C)} &nbsp;&nbsp; D) ${escapeHtml(item.D)}</p>
    </div>
  `).join("");
  w.document.write(`<html><head><meta charset="UTF-8"/></head><body style="font-family:'Noto Sans Kannada',Arial,sans-serif;padding:24px;">
    <h2>${escapeHtml(examConfig.title)}</h2>
    <p>Date: ${examConfig.date} | Duration: ${examConfig.durationMin} Mins | Total Marks: ${examConfig.questions.length * examConfig.marksPerQ}</p>
    <hr/>${qs}</body></html>`);
  w.print();
}

// ---------- One-Time Exam Lock & Admin Re-Open ----------
function getExamLockKey(regNo, dateStr) {
  return `${String(regNo).trim().toUpperCase()}__${dateStr}`;
}

function renderExamLocksTable() {
  const tbody = document.getElementById("examLocksBody");
  if (!tbody) return;
  const entries = Object.entries(examLocks);
  if (!entries.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:#64748b;">No exam attempts recorded yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = entries.map(([key, lock]) => {
    const st = students.find(s => s.regNo.toUpperCase() === lock.regNo.toUpperCase());
    const isCompleted = lock.status === "COMPLETED";
    return `<tr>
      <td><b>${escapeHtml(lock.regNo)}</b></td>
      <td>${escapeHtml(st ? st.name : "-")}</td>
      <td>${escapeHtml(lock.date)}</td>
      <td><span class="pill ${isCompleted ? "pill-red" : "pill-green"}">${isCompleted ? "EXAM COMPLETED (LOCKED)" : "RE-OPENED (ACTIVE)"}</span></td>
      <td>${lock.attempts || 1}</td>
      <td>${lock.score !== undefined ? `${lock.score}/${lock.maxScore}` : "-"}</td>
      <td>
        ${isCompleted
          ? `<button class="btn-primary btn-sm" onclick="reopenStudentExam('${escapeHtml(key)}')">Re-Open Exam</button>`
          : `<button class="btn-secondary btn-sm" onclick="lockStudentExam('${escapeHtml(key)}')">Lock Again</button>`}
      </td>
    </tr>`;
  }).join("");
}

function reopenStudentExam(key) {
  if (!examLocks[key]) return;
  examLocks[key].status = "OPEN";
  examLocks[key].updatedAt = new Date().toISOString();
  saveLocal();
  renderExamLocksTable();
  alert("Exam Re-Opened! Student can now login once more for this scheduled date.");
}

function lockStudentExam(key) {
  if (!examLocks[key]) return;
  examLocks[key].status = "COMPLETED";
  examLocks[key].updatedAt = new Date().toISOString();
  saveLocal();
  renderExamLocksTable();
}

// ---------- Online Exam Runner ----------
function startOnlineExam(scope) {
  const isHome = scope === "home";
  const reg = (document.getElementById(isHome ? "homeExRegInput" : "exRegInput").value || "").trim().toLowerCase();
  const dateVal = document.getElementById(isHome ? "homeExDateInput" : "exDateInput").value;
  const msg = document.getElementById(isHome ? "homeExamGateMsg" : "examGateMsg");

  if (!examConfig.active) {
    msg.textContent = "Exam is currently locked by Admin.";
    return;
  }
  const st = students.find(s => s.regNo.toLowerCase() === reg);
  if (!st) {
    msg.textContent = "Invalid Register No. Not found in Admin records.";
    return;
  }
  if (!dateVal || dateVal !== examConfig.date) {
    msg.textContent = `Scheduled Exam Date is ${examConfig.date}. Please enter the exact scheduled date.`;
    return;
  }
  if (!examConfig.questions.length) {
    msg.textContent = "No questions added by Admin yet.";
    return;
  }

  const lockKey = getExamLockKey(st.regNo, dateVal);
  const existingLock = examLocks[lockKey];
  if (existingLock && existingLock.status === "COMPLETED") {
    msg.textContent = "Exam Completed — Re-login is blocked. Ask Admin to Re-open your exam.";
    return;
  }

  msg.textContent = "";
  activeExamStudent = st;
  activeExamScope = scope;
  activeExamDate = dateVal;

  const gateId = isHome ? "homeExamGateCard" : "examGateCard";
  const resId = isHome ? "homeExamResultCard" : "examResultCard";
  const runId = isHome ? "homeExamRunnerCard" : "examRunnerCard";
  const titleId = isHome ? "homeRunExamTitle" : "runExamTitle";
  const infoId = isHome ? "homeRunStudentInfo" : "runStudentInfo";
  const formId = isHome ? "homeExamQuestionsForm" : "examQuestionsForm";
  const timerId = isHome ? "homeExamTimer" : "examTimer";

  document.getElementById(gateId).classList.add("hidden");
  document.getElementById(resId).classList.add("hidden");
  document.getElementById(runId).classList.remove("hidden");
  document.getElementById(titleId).textContent = examConfig.title;
  document.getElementById(infoId).textContent = `Candidate: ${st.name} (${st.regNo}) • Date: ${dateVal} • Marks/Q: ${examConfig.marksPerQ}`;

  document.getElementById(formId).innerHTML = examConfig.questions.map((item, idx) => `
    <div class="q-card">
      <p class="kn-text"><b>Q${idx + 1}. ${escapeHtml(item.q)}</b> <small>(${examConfig.marksPerQ} Marks)</small></p>
      ${["A", "B", "C", "D"].map(opt => `
        <label class="q-opt kn-text"><input type="radio" name="q_${scope}_${item.id}" value="${opt}" /> ${opt}) ${escapeHtml(item[opt])}</label>
      `).join("")}
    </div>
  `).join("");

  examSecondsLeft = examConfig.durationMin * 60;
  updateTimerLabel(timerId);
  clearInterval(examTimerInterval);
  examTimerInterval = setInterval(() => {
    examSecondsLeft--;
    updateTimerLabel(timerId);
    if (examSecondsLeft <= 0) {
      clearInterval(examTimerInterval);
      submitOnlineExam(true, scope);
    }
  }, 1000);
}

function updateTimerLabel(timerId) {
  const m = String(Math.floor(examSecondsLeft / 60)).padStart(2, "0");
  const s = String(examSecondsLeft % 60).padStart(2, "0");
  const el = document.getElementById(timerId);
  if (el) el.textContent = `${m}:${s}`;
}

async function submitOnlineExam(isTimeOut, scope) {
  clearInterval(examTimerInterval);
  const isHome = scope === "home";
  let correct = 0;
  examConfig.questions.forEach(item => {
    const picked = document.querySelector(`input[name="q_${scope}_${item.id}"]:checked`);
    if (picked && picked.value === item.ans) correct++;
  });
  const totalQ = examConfig.questions.length;
  const score = correct * examConfig.marksPerQ;
  const maxScore = totalQ * examConfig.marksPerQ;

  const lockKey = getExamLockKey(activeExamStudent.regNo, activeExamDate);
  const prevAttempts = (examLocks[lockKey] && examLocks[lockKey].attempts) || 0;
  examLocks[lockKey] = {
    regNo: activeExamStudent.regNo,
    date: activeExamDate,
    status: "COMPLETED",
    attempts: prevAttempts + 1,
    score,
    maxScore,
    updatedAt: new Date().toISOString()
  };

  examResults.push({
    regNo: activeExamStudent.regNo, name: activeExamStudent.name, date: activeExamDate,
    score, maxScore, correct, totalQ, isTimeOut, at: new Date().toISOString()
  });

  activeExamStudent.examStatus = "Appeared";
  saveLocal();
  renderExamLocksTable();

  if (supabaseClient) {
    await supabaseClient.from("exam_results").insert({
      reg_no: activeExamStudent.regNo, exam_date: activeExamDate, score, max_score: maxScore, is_timeout: isTimeOut
    });
    await supabaseClient.from("exam_locks").upsert({
      id: lockKey, reg_no: activeExamStudent.regNo, exam_date: activeExamDate,
      status: "COMPLETED", attempt_count: prevAttempts + 1, updated_at: new Date().toISOString()
    });
  }

  const runId = isHome ? "homeExamRunnerCard" : "examRunnerCard";
  const resId = isHome ? "homeExamResultCard" : "examResultCard";
  const gateId = isHome ? "homeExamGateCard" : "examGateCard";

  document.getElementById(runId).classList.add("hidden");
  const res = document.getElementById(resId);
  res.classList.remove("hidden");
  res.innerHTML = `
    <h3 style="color:#065f46;">${isTimeOut ? "Time Out — Exam Auto-Submitted!" : "Exam Completed & Submitted!"}</h3>
    <p style="margin-top:8px;"><b>Student:</b> ${escapeHtml(activeExamStudent.name)} (${escapeHtml(activeExamStudent.regNo)})</p>
    <p><b>Correct Answers:</b> ${correct} / ${totalQ}</p>
    <p><b>Marks Obtained:</b> ${score} / ${maxScore}</p>
    <p class="hint" style="color:#991b1b;font-weight:700;">One-Time Exam Locked: Re-login is blocked until Admin Re-opens.</p>
    <button class="btn-secondary" style="margin-top:12px;" onclick="document.getElementById('${gateId}').classList.remove('hidden');document.getElementById('${resId}').classList.add('hidden');">Back to Exam Login</button>
  `;
}

// ---------- Admin Credentials Management ----------
function loadCredentialsForm() {
  document.getElementById("credAdminUser").value = credentials.admin.username || "admin";
  document.getElementById("credAdminPass").value = credentials.admin.password || "admin123";
  document.getElementById("credStaffUser").value = credentials.staff.username || "staff";
  document.getElementById("credStaffPass").value = credentials.staff.password || "staff123";
  document.getElementById("credStudentPass").value = credentials.studentDefaultPassword || "1234";
  renderBranchCredentialsTable();
  loadStudentPassInput();
}

async function saveRoleCredentials() {
  const newAdminUser = document.getElementById("credAdminUser").value.trim() || "admin";
  const newAdminPass = document.getElementById("credAdminPass").value.trim() || "admin123";
  const newStaffUser = document.getElementById("credStaffUser").value.trim() || "staff";
  const newStaffPass = document.getElementById("credStaffPass").value.trim() || "staff123";
  const newStudentPass = document.getElementById("credStudentPass").value.trim() || "1234";

  credentials.admin.username = newAdminUser;
  credentials.admin.password = newAdminPass;
  credentials.staff.username = newStaffUser;
  credentials.staff.password = newStaffPass;
  credentials.studentDefaultPassword = newStudentPass;
  saveLocal();

  // config.js ನಿಂದ ನೇರವಾಗಿ URL ಮತ್ತು Key ತೆಗೆದುಕೊಂಡು ಕನೆಕ್ಟ್ ಆಗುವುದು
  const cfg = window.MCEC_CONFIG || {};
  const sbUrl = cfg.SUPABASE_URL;
  const sbKey = cfg.SUPABASE_ANON_KEY;

  if (!window.supabase || !sbUrl || !sbKey) {
    alert("Error: config.js ಅಥವಾ Supabase ಲೈಬ್ರರಿ ಲೋಡ್ ಆಗಿಲ್ಲ!");
    return;
  }

  const client = window.supabase.createClient(sbUrl, sbKey);

  const { data, error } = await client
    .from("app_settings")
    .update({
      admin_user: newAdminUser,
      admin_pass: newAdminPass,
      staff_user: newStaffUser,
      staff_pass: newStaffPass
    })
    .eq("id", "main")
    .select();

  if (error) {
    alert("Supabase Error: " + error.message);
    return;
  }

  if (!data || data.length === 0) {
    alert("ಸೇವ್ ಆಗಲಿಲ್ಲ! Supabase ನಲ್ಲಿ app_settings ಟೇಬಲ್‌ನ RLS Policy ಅನುಮತಿ ಇಲ್ಲ.");
    return;
  }

  alert("ಈಗ ನಿಜವಾಗಿಯೂ Supabase ಸರ್ವರ್‌ನಲ್ಲಿ ಶಾಶ್ವತವಾಗಿ ಸೇವ್ ಆಗಿದೆ!");
}



function addOrUpdateBranchLogin() {
  const code = document.getElementById("branchCodeInput").value.trim().toUpperCase();
  const name = document.getElementById("branchNameInput").value.trim() || code;
  const password = document.getElementById("branchPassInput").value.trim();
  if (!code || !password) return alert("Enter Branch Code and Password.");
  credentials.branches = credentials.branches || [];
  const idx = credentials.branches.findIndex(b => b.code.toUpperCase() === code);
  if (idx >= 0) credentials.branches[idx] = { code, name, password };
  else credentials.branches.push({ code, name, password });
  saveLocal();
  document.getElementById("branchCodeInput").value = "";
  document.getElementById("branchNameInput").value = "";
  document.getElementById("branchPassInput").value = "";
  renderBranchCredentialsTable();
  alert("Branch login saved!");
}

function deleteBranchLogin(code) {
  credentials.branches = (credentials.branches || []).filter(b => b.code !== code);
  saveLocal();
  renderBranchCredentialsTable();
}

function renderBranchCredentialsTable() {
  const tbody = document.getElementById("branchCredentialsBody");
  const list = credentials.branches || [];
  tbody.innerHTML = list.length ? list.map(b => `
    <tr>
      <td><b>${escapeHtml(b.code)}</b></td>
      <td>${escapeHtml(b.name)}</td>
      <td><code>${escapeHtml(b.password)}</code></td>
      <td><button class="btn-danger" onclick="deleteBranchLogin('${escapeHtml(b.code)}')">Del</button></td>
    </tr>
  `).join("") : `<tr><td colspan="4" style="color:#64748b;">No branches added.</td></tr>`;
}

function loadStudentPassInput() {
  const reg = document.getElementById("credStudentSelect").value;
  const st = students.find(s => s.regNo === reg);
  if (st) document.getElementById("credStudentCustomPass").value = st.customPassword || "";
}

function saveStudentCustomPass() {
  const reg = document.getElementById("credStudentSelect").value;
  const st = students.find(s => s.regNo === reg);
  if (!st) return;
  st.customPassword = document.getElementById("credStudentCustomPass").value.trim();
  saveLocal();
  alert(`Password updated for ${st.regNo} (${st.name}).`);
}

// ---------- Admin Logo & Show/Hide Controls (Permanent Supabase Storage + DB) ----------
async function fetchLogoFromSupabase() {
  if (!supabaseClient) return "";
  try {
    const { data, error } = await supabaseClient
      .from("site_settings")
      .select("logo_url")
      .eq("id", "default")
      .single();
    if (!error && data && data.logo_url) {
      customLogo = data.logo_url;
      localStorage.setItem("mcec_v4_logo", customLogo);
      applyLogoEverywhere();
      return data.logo_url;
    }
  } catch (_) {}
  return "";
}

async function uploadAdminLogo() {
  const input = document.getElementById("adminLogoInput");
  const file = input && input.files && input.files[0];
  if (!file) return alert("Please select a logo image first.");

  const dataUrl = await fileToDataUrl(input);
  if (dataUrl) {
    customLogo = dataUrl;
    applyLogoEverywhere();
  }

  if (supabaseClient) {
    try {
      const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
      const filePath = `logos/center-logo.${ext}`;

      const { error: uploadError } = await supabaseClient.storage
        .from("branding")
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: pubData } = supabaseClient.storage
        .from("branding")
        .getPublicUrl(filePath);

      const permanentUrl = `${pubData.publicUrl}?v=${Date.now()}`;

      const { error: dbError } = await supabaseClient
        .from("site_settings")
        .upsert({
          id: "default",
          logo_url: permanentUrl,
          updated_at: new Date().toISOString()
        });

      if (dbError) throw dbError;

      customLogo = permanentUrl;
      localStorage.setItem("mcec_v4_logo", customLogo);
      applyLogoEverywhere();
      alert("Logo permanently saved to Supabase Storage & Database!");
      return;
    } catch (err) {
      console.error("Supabase logo upload error:", err);
      alert("Supabase upload warning: " + (err.message || err) + "\nSaved temporarily in browser.");
    }
  }

  localStorage.setItem("mcec_v4_logo", customLogo);
  alert("Logo applied in browser (configure Supabase for permanent sync).");
}

async function resetDefaultLogo() {
  customLogo = "assets/logo.jpg";
  localStorage.removeItem("mcec_v4_logo");
  if (supabaseClient) {
    try {
      await supabaseClient
        .from("site_settings")
        .upsert({
          id: "default",
          logo_url: "assets/logo.jpg",
          updated_at: new Date().toISOString()
        });
    } catch (_) {}
  }
  applyLogoEverywhere();
  alert("Reset to default logo.");
}

// Fetch permanent logo on startup & after login
fetchLogoFromSupabase();
fetchVisibilityFromSupabase();
const _origHandleLoginLogo = handleLogin;
handleLogin = async function(e) {
  const res = _origHandleLoginLogo(e);
  await Promise.all([fetchLogoFromSupabase(), fetchVisibilityFromSupabase()]);
  if (currentUser && currentUser.role !== "admin") {
    applyRoleSidebarVisibility();
    const active = getActiveTabId();
    if (!isTabAllowedForUser(currentUser.role, active)) {
      const fallback = getFirstAllowedTabForCurrentUser();
      showTab(fallback, document.querySelector(`.side-btn[data-tab=${fallback}]`));
    }
  }
  return res;
};

function renderVisibilityMatrix() {
  const tbody = document.getElementById("visibilityMatrixBody");
  if (!tbody) return;
  visibility = mergeVisibility(visibility);
  tbody.innerHTML = Object.entries(TAB_LABELS).map(([tab, label]) => {
    const isLockedBranchDash = (tab === "overview");
    return `
    <tr>
      <td><b>${escapeHtml(label)}</b></td>
      <td>
        ${isLockedBranchDash
          ? `<input type="checkbox" data-role="subbranch" data-tab="${tab}" disabled title="Permanently hidden for Branch" /> <small style="color:#dc2626;font-weight:700;">Hidden</small>`
          : `<input type="checkbox" data-role="subbranch" data-tab="${tab}" ${visibility.subbranch[tab] ? "checked" : ""} />`}
      </td>
      <td><input type="checkbox" data-role="staff" data-tab="${tab}" ${visibility.staff[tab] ? "checked" : ""} /></td>
      <td><input type="checkbox" data-role="student" data-tab="${tab}" ${visibility.student[tab] ? "checked" : ""} /></td>
    </tr>`;
  }).join("");
}

async function saveVisibilityMatrix() {
  if (!visibility.subbranch) visibility.subbranch = {};
  if (!visibility.staff) visibility.staff = {};
  if (!visibility.student) visibility.student = {};
  document.querySelectorAll("#visibilityMatrixBody input[type=checkbox]").forEach(cb => {
    if (!visibility[cb.dataset.role]) visibility[cb.dataset.role] = {};
    visibility[cb.dataset.role][cb.dataset.tab] = cb.checked;
  });
  // Permanently enforce Branch Dashboard hidden
  visibility.subbranch.overview = false;
  saveLocal();
  applyRoleSidebarVisibility();
  if (supabaseClient) {
    try {
      await supabaseClient.from("portal_settings").upsert({
        key: "role_visibility_v4",
        value_json: visibility,
        updated_at: new Date().toISOString()
      });
    } catch (_) {}
  }
  if (currentUser && currentUser.role !== "admin" && !isTabAllowedForUser(currentUser.role, getActiveTabId())) {
    const fallback = getFirstAllowedTabForCurrentUser();
    showTab(fallback, document.querySelector(`.side-btn[data-tab=${fallback}]`));
  }
  alert("Show/Hide settings saved for Branch, Teacher/Staff & Student!");
}

function getActiveTabId() {
  const pane = Array.from(document.querySelectorAll(".tab-pane")).find(p => !p.classList.contains("hidden"));
  return pane ? pane.id.replace(/^tab-/, "") : "overview";
}

async function fetchVisibilityFromSupabase() {
  if (!supabaseClient) return;
  try {
    const { data, error } = await supabaseClient
      .from("portal_settings")
      .select("value_json")
      .eq("key", "role_visibility_v4")
      .single();
    if (!error && data && data.value_json) {
      visibility = mergeVisibility(data.value_json);
      saveLocal();
      applyRoleSidebarVisibility();
      renderVisibilityMatrix();
    }
  } catch (_) {}
}

// ---------- Supabase Sync ----------
function saveSupabaseConfig() {
  const url = document.getElementById("sbUrl").value.trim();
  const key = document.getElementById("sbKey").value.trim();
  localStorage.setItem("mcec_sb_url", url);
  localStorage.setItem("mcec_sb_key", key);
  initSupabase();
  document.getElementById("sbStatus").textContent = supabaseClient
    ? "Supabase connected!"
    : "Cleared config. Running in offline localStorage mode.";
}

async function syncFromSupabase() {
  if (!supabaseClient) return alert("Save valid Supabase URL & Anon Key first.");
  const { data, error } = await supabaseClient.from("students").select("data_json");
  if (error) return alert("Supabase error: " + error.message);
  if (data && data.length) {
    students = data.map(r => r.data_json).filter(Boolean);
    saveLocal();
    renderAll();
    alert(`Synced ${students.length} students from Supabase!`);
  }
}

// ---------- v5 Live Home Page CMS (Fixed Immediate Live Update + Safe Upload) ----------
const DEFAULT_HOME_CMS = {
  heroTitle: "Maruthi Computer Education Center",
  heroSubtitle: "Computer Training • Tally Prime • DTP • Typing • Verified Certification",
  footerText: "© 2026 Maruthi Computer Education Center",
  trainingImages: ["assets/training-1.svg", "assets/training-2.svg"],
  brochureImages: ["assets/brochure-1.svg", "assets/brochure-2.svg"],
  videos: [{ type: "poster", src: "assets/promo-video.svg" }]
};

function makeFallbackSvg(label) {
  return "data:image/svg+xml;utf8," + encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='640' height='360' viewBox='0 0 640 360'>
      <rect width='640' height='360' fill='#e2e8f0'/>
      <text x='50%' y='50%' dominant-baseline='middle' text-anchor='middle' fill='#475569' font-family='Arial, sans-serif' font-size='22' font-weight='bold'>${label}</text>
    </svg>`
  );
}

let homeCms = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem("mcec_v5_home_cms"));
    if (saved && typeof saved === "object") {
      return {
        heroTitle: saved.heroTitle || DEFAULT_HOME_CMS.heroTitle,
        heroSubtitle: saved.heroSubtitle || DEFAULT_HOME_CMS.heroSubtitle,
        footerText: saved.footerText || DEFAULT_HOME_CMS.footerText,
        trainingImages: Array.isArray(saved.trainingImages) ? saved.trainingImages : [...DEFAULT_HOME_CMS.trainingImages],
        brochureImages: Array.isArray(saved.brochureImages) ? saved.brochureImages : [...DEFAULT_HOME_CMS.brochureImages],
        videos: Array.isArray(saved.videos) ? saved.videos : [...DEFAULT_HOME_CMS.videos]
      };
    }
  } catch (_) {}
  return JSON.parse(JSON.stringify(DEFAULT_HOME_CMS));
})();

const cmsChannel = ("BroadcastChannel" in window) ? new BroadcastChannel("mcec_home_cms_live") : null;
if (cmsChannel) {
  cmsChannel.onmessage = (ev) => {
    if (ev.data && ev.data.cms) {
      homeCms = ev.data.cms;
      renderHomeCms();
    }
  };
}
window.addEventListener("storage", (ev) => {
  if (ev.key === "mcec_v5_home_cms" && ev.newValue) {
    try {
      homeCms = JSON.parse(ev.newValue);
      renderHomeCms();
    } catch (_) {}
  }
});

function toYouTubeEmbed(url) {
  const m = String(url || "").match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  return m ? `https://www.youtube.com/embed/${m[1]}` : "";
}

function getCmsSupabaseClient() {
  if (typeof supabaseClient !== "undefined" && supabaseClient) return supabaseClient;
  const cfg = window.MCEC_CONFIG || {};
  const url = localStorage.getItem("mcec_sb_url") || cfg.SUPABASE_URL || "";
  const key = localStorage.getItem("mcec_sb_key") || cfg.SUPABASE_ANON_KEY || "";
  if (url && key && window.supabase) {
    return window.supabase.createClient(url, key);
  }
  return null;
}

async function uploadCmsFileToStorage(file, folder) {
  const sb = getCmsSupabaseClient();
  if (!sb || !file) return "";
  try {
    const rawExt = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
    const filePath = `home-cms/${folder}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${rawExt}`;
    const { error: uploadError } = await sb.storage
      .from("branding")
      .upload(filePath, file, { upsert: true, contentType: file.type || undefined });
    if (uploadError) throw uploadError;
    const { data: pubData } = sb.storage.from("branding").getPublicUrl(filePath);
    return pubData && pubData.publicUrl ? pubData.publicUrl : "";
  } catch (err) {
    console.warn("Supabase Storage upload skipped/failed:", err.message || err);
    return "";
  }
}

async function fetchHomeCmsFromSupabase() {
  const sb = getCmsSupabaseClient();
  if (!sb) return;
  try {
    const { data, error } = await sb
      .from("portal_settings")
      .select("value_json")
      .eq("key", "home_cms_v5")
      .single();
    if (!error && data && data.value_json && typeof data.value_json === "object") {
      homeCms = {
        heroTitle: data.value_json.heroTitle || DEFAULT_HOME_CMS.heroTitle,
        heroSubtitle: data.value_json.heroSubtitle || DEFAULT_HOME_CMS.heroSubtitle,
        footerText: data.value_json.footerText || DEFAULT_HOME_CMS.footerText,
        trainingImages: Array.isArray(data.value_json.trainingImages) ? data.value_json.trainingImages : [],
        brochureImages: Array.isArray(data.value_json.brochureImages) ? data.value_json.brochureImages : [],
        videos: Array.isArray(data.value_json.videos) ? data.value_json.videos : []
      };
      try { localStorage.setItem("mcec_v5_home_cms", JSON.stringify(homeCms)); } catch (_) {}
      renderHomeCms();
      loadCmsEditorForm();
    }
  } catch (_) {}
}

function renderHomeCms() {
  const hTitle = document.getElementById("cmsHeroTitle");
  const hSub = document.getElementById("cmsHeroSubtitle");
  const fText = document.getElementById("cmsFooterText");
  if (hTitle) hTitle.textContent = homeCms.heroTitle || DEFAULT_HOME_CMS.heroTitle;
  if (hSub) hSub.textContent = homeCms.heroSubtitle || DEFAULT_HOME_CMS.heroSubtitle;
  if (fText) fText.textContent = homeCms.footerText || DEFAULT_HOME_CMS.footerText;

  const fallbackImg = makeFallbackSvg("Image Not Found");
  const fallbackVid = makeFallbackSvg("Video Preview");

  const tGrid = document.getElementById("cmsTrainingGrid");
  if (tGrid) {
    tGrid.innerHTML = (homeCms.trainingImages || []).map(src =>
      `<div class="media-frame"><img src="${escapeHtml(src)}" alt="Training" onerror="this.onerror=null;this.src='${fallbackImg}';" /></div>`
    ).join("");
  }

  const bGrid = document.getElementById("cmsBrochureGrid");
  if (bGrid) {
    bGrid.innerHTML = (homeCms.brochureImages || []).map(src =>
      `<div class="media-frame"><img src="${escapeHtml(src)}" alt="Brochure" onerror="this.onerror=null;this.src='${fallbackImg}';" /></div>`
    ).join("");
  }

  const vBox = document.getElementById("cmsVideoBox");
  if (vBox) {
    vBox.innerHTML = (homeCms.videos || []).map(v => {
      if (v.type === "youtube") {
        return `<div class="media-frame"><iframe src="${escapeHtml(v.src)}" allowfullscreen></iframe></div>`;
      }
      if (v.type === "video") {
        return `<div class="media-frame"><video src="${escapeHtml(v.src)}" controls playsinline></video></div>`;
      }
      return `<div class="media-frame"><img src="${escapeHtml(v.src)}" alt="Video Preview" onerror="this.onerror=null;this.src='${fallbackVid}';" /></div>`;
    }).join("");
  }

  renderCmsManageLists();
}

function renderCmsManageLists() {
  const tList = document.getElementById("cmsTrainingManageList");
  const bList = document.getElementById("cmsBrochureManageList");
  const vList = document.getElementById("cmsVideoManageList");
  const fallbackImg = makeFallbackSvg("Upload or Paste URL");
  const fallbackVid = makeFallbackSvg("YouTube / Video");

  if (tList) {
    tList.innerHTML = (homeCms.trainingImages || []).map((src, i) => `
      <div class="cms-item-card">
        <img src="${escapeHtml(src)}" alt="Training ${i + 1}" onerror="this.onerror=null;this.src='${fallbackImg}';" />
        <button class="btn-danger" onclick="removeCmsMedia('training', ${i})">Remove</button>
      </div>
    `).join("");
  }
  if (bList) {
    bList.innerHTML = (homeCms.brochureImages || []).map((src, i) => `
      <div class="cms-item-card">
        <img src="${escapeHtml(src)}" alt="Brochure ${i + 1}" onerror="this.onerror=null;this.src='${fallbackImg}';" />
        <button class="btn-danger" onclick="removeCmsMedia('brochure', ${i})">Remove</button>
      </div>
    `).join("");
  }
  if (vList) {
    vList.innerHTML = (homeCms.videos || []).map((v, i) => `
      <div class="cms-item-card">
        ${v.type === "video"
          ? `<video src="${escapeHtml(v.src)}" controls muted playsinline></video>`
          : `<img src="${v.type === "youtube" ? "assets/promo-video.svg" : escapeHtml(v.src)}" alt="Video ${i + 1}" onerror="this.onerror=null;this.src='${fallbackVid}';" />`}
        <button class="btn-danger" onclick="removeCmsVideo(${i})">Remove</button>
      </div>
    `).join("");
  }
}

async function saveHomeCmsImmediate() {
  let localSaved = true;
  try {
    localStorage.setItem("mcec_v5_home_cms", JSON.stringify(homeCms));
  } catch (err) {
    localSaved = false;
    console.warn("localStorage quota exceeded for homeCms:", err);
  }
  if (cmsChannel) {
    try { cmsChannel.postMessage({ cms: homeCms }); } catch (_) {}
  }
  renderHomeCms();

  const sb = getCmsSupabaseClient();
  if (sb) {
    try {
      await sb.from("portal_settings").upsert({
        key: "home_cms_v5",
        value_json: homeCms,
        updated_at: new Date().toISOString()
      });
    } catch (err) {
      console.warn("Supabase portal_settings save error:", err);
    }
  }
  return localSaved;
}

function loadCmsEditorForm() {
  const t = document.getElementById("cmsHeroTitleInput");
  const s = document.getElementById("cmsHeroSubInput");
  const f = document.getElementById("cmsFooterInput");
  if (t) t.value = homeCms.heroTitle || "";
  if (s) s.value = homeCms.heroSubtitle || "";
  if (f) f.value = homeCms.footerText || "";
  renderCmsManageLists();
}

async function saveCmsTextLive() {
  homeCms.heroTitle = document.getElementById("cmsHeroTitleInput").value.trim() || DEFAULT_HOME_CMS.heroTitle;
  homeCms.heroSubtitle = document.getElementById("cmsHeroSubInput").value.trim() || DEFAULT_HOME_CMS.heroSubtitle;
  homeCms.footerText = document.getElementById("cmsFooterInput").value.trim() || DEFAULT_HOME_CMS.footerText;
  await saveHomeCmsImmediate();
  alert("Home Page text updated immediately!");
}

async function resetCmsDefaults() {
  homeCms = JSON.parse(JSON.stringify(DEFAULT_HOME_CMS));
  await saveHomeCmsImmediate();
  loadCmsEditorForm();
  alert("Reset Home Page to default media & text.");
}

async function addCmsMedia(kind) {
  const fileEl = document.getElementById(kind === "training" ? "cmsTrainingFile" : "cmsBrochureFile");
  const urlEl = document.getElementById(kind === "training" ? "cmsTrainingUrl" : "cmsBrochureUrl");
  const file = fileEl && fileEl.files && fileEl.files[0];
  let src = "";

  if (file) {
    src = await uploadCmsFileToStorage(file, kind);
    if (!src) {
      src = await fileToDataUrl(fileEl);
    }
  }
  if (!src && urlEl) src = (urlEl.value || "").trim();
  if (!src) return alert("Choose an image file or paste an image URL.");

  if (kind === "training") homeCms.trainingImages.push(src);
  else homeCms.brochureImages.push(src);

  if (fileEl) fileEl.value = "";
  if (urlEl) urlEl.value = "";
  const localSaved = await saveHomeCmsImmediate();
  if (!localSaved) {
    alert("Image added live! Note: File is large for browser localStorage. Connect Supabase Storage or use an image URL for permanent storage across reloads.");
  } else {
    alert((kind === "training" ? "Training photo" : "Brochure image") + " added & updated live!");
  }
}

async function removeCmsMedia(kind, idx) {
  if (kind === "training") homeCms.trainingImages.splice(idx, 1);
  else homeCms.brochureImages.splice(idx, 1);
  await saveHomeCmsImmediate();
}

async function addCmsVideo() {
  const fileEl = document.getElementById("cmsVideoFile");
  const urlEl = document.getElementById("cmsVideoUrl");
  const file = fileEl && fileEl.files && fileEl.files[0];
  let src = "";
  let type = "video";

  if (file) {
    src = await uploadCmsFileToStorage(file, "video");
    if (!src) {
      if (file.size <= 3 * 1024 * 1024) {
        src = await fileToDataUrl(fileEl);
      } else {
        src = URL.createObjectURL(file);
      }
    }
  }
  if (!src && urlEl) {
    const raw = (urlEl.value || "").trim();
    if (!raw) return alert("Upload a video file or paste a YouTube/MP4 link.");
    const yt = toYouTubeEmbed(raw);
    if (yt) { src = yt; type = "youtube"; }
    else { src = raw; type = "video"; }
  }

  homeCms.videos.push({ type, src });
  if (fileEl) fileEl.value = "";
  if (urlEl) urlEl.value = "";
  const localSaved = await saveHomeCmsImmediate();
  if (!localSaved || src.startsWith("blob:")) {
    alert("Video added live for this session! For permanent video across reloads, paste a YouTube / MP4 link or enable Supabase Storage bucket 'branding'.");
  } else {
    alert("Video added & updated live!");
  }
}

async function removeCmsVideo(idx) {
  homeCms.videos.splice(idx, 1);
  await saveHomeCmsImmediate();
}

const _origHandleLogin = handleLogin;
handleLogin = function(e) {
  _origHandleLogin(e);
  loadCmsEditorForm();
};

renderHomeCms();
fetchHomeCmsFromSupabase();

// ---------- Integrated v10.5 Official A4 Certificate Sync ----------
let certCustomPhoto = "";
let certCustomQr = "";

function initCertWatermarkLines() {
  const wm = document.getElementById("certWatermarkBg");
  if (!wm || wm.dataset.ready) return;
  const rowText = "Maruthi Computer Education Center  •  ".repeat(6);
  let html = "";
  for (let i = 0; i < 46; i++) {
    html += `<div class="wm-line">${i % 2 === 1 ? "   " : ""}${rowText}</div>`;
  }
  wm.innerHTML = html;
  wm.dataset.ready = "1";
}

function renderCertBarcode(codeStr) {
  const svg = document.getElementById("certBarcodeSvg");
  const label = document.getElementById("certBarcodeText");
  if (!svg || !label) return;
  const clean = String(codeStr || "2026041903").toUpperCase().replace(/[^A-Z0-9\-\.\ \$\/\+\%]/g, "");
  label.textContent = `*${clean}*`;
  const patterns = {
    "0":"101001101101","1":"110100101011","2":"101100101011","3":"110110010101",
    "4":"101001101011","5":"101001101101","6":"101100110101","7":"101001011011",
    "8":"110100101101","9":"101100101101","A":"110101001011","B":"101101001011",
    "C":"110110100101","D":"101011001011","E":"110101100101","F":"101101100101",
    "G":"101010011011","H":"110101001101","I":"101101001101","J":"101011001101",
    "K":"110101010011","L":"101101010011","M":"110110101001","N":"101011010011",
    "O":"110101101001","P":"101101101001","Q":"101010110011","R":"110101011001",
    "S":"101101011001","T":"101011011001","U":"110010101011","V":"100110101011",
    "W":"110011010101","X":"100101101011","Y":"110010110101","Z":"100110110101",
    "-":"100101011011",".":"110010101101"," ":"100110101101","*":"100101101101"
  };
  const seq = `*${clean}*`;
  let bits = "";
  for (const ch of seq) bits += (patterns[ch] || patterns["0"]) + "0";
  svg.setAttribute("viewBox", `0 0 ${bits.length} 36`);
  let rects = `<rect width="${bits.length}" height="36" fill="#ffffff"/>`;
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === "1") rects += `<rect x="${i}" y="0" width="1" height="36" fill="#000000"/>`;
  }
  svg.innerHTML = rects;
}

function splitCertCourseLines(fullText) {
  const c1 = document.getElementById("certOutCourse1");
  const c2 = document.getElementById("certOutCourse2");
  if (!c1 || !c2) return;
  const words = String(fullText || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) { c1.textContent = ""; c2.textContent = ""; return; }
  const maxW = Math.max(120, (c1.clientWidth || 420) - 18);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = "800 15px Arial, Helvetica, sans-serif";
  let line1 = "";
  let idx = words.length;
  for (let i = 0; i < words.length; i++) {
    const cand = line1 ? line1 + " " + words[i] : words[i];
    if (ctx.measureText(cand).width + cand.length * 0.4 <= maxW || i === 0) line1 = cand;
    else { idx = i; break; }
  }
  c1.textContent = line1;
  c2.textContent = words.slice(idx).join(" ");
}

function syncCertificateFromStudent() {
  initCertWatermarkLines();
  const sel = document.getElementById("certStudentSelect");
  const reg = sel ? sel.value : "";
  const s = students.find(x => x.regNo === reg) || students[0];
  if (!s) return;
  certCustomPhoto = "";
  certCustomQr = "";
  const { grade } = calcGrade(s.marks || {});
  const issueDate = s.issueDate || new Date().toISOString().slice(0, 10);
  const duration = (s.admissionDate ? `${s.admissionDate} TO ${issueDate}` : `2026-01-01 TO ${issueDate}`);
  const certNo = s.certNo || ("CERT" + String(s.regNo || "").replace(/\D/g, "") || "2026041903");

  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setVal("certInRegNo", s.regNo);
  setVal("certInCertNo", certNo);
  setVal("certInName", s.name);
  setVal("certInCourse", s.course);
  setVal("certInDuration", duration);
  setVal("certInGrade", grade);
  setVal("certInDate", issueDate);

  const photoEl = document.getElementById("certPhoto");
  if (photoEl) photoEl.src = s.photo || AVATAR_SVG;
  updateCertificatePreview();
}

function resetCertificateOverride() { syncCertificateFromStudent(); }

function updateCertificatePreview() {
  initCertWatermarkLines();
  const regNo = (document.getElementById("certInRegNo") || {}).value || "";
  const certNo = (document.getElementById("certInCertNo") || {}).value || "";
  const name = (document.getElementById("certInName") || {}).value || "";
  const course = (document.getElementById("certInCourse") || {}).value || "";
  const duration = (document.getElementById("certInDuration") || {}).value || "";
  const grade = (document.getElementById("certInGrade") || {}).value || "";
  const dateVal = (document.getElementById("certInDate") || {}).value || "";

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt("certOutRegNo", regNo);
  setTxt("certOutCertNo", certNo);
  setTxt("certOutName", name);
  setTxt("certOutDuration", duration);
  setTxt("certOutGrade", grade);
  setTxt("certOutDate", dateVal);

  splitCertCourseLines(course);
  renderCertBarcode(certNo);

  const qrBox = document.getElementById("certQr");
  if (qrBox) {
    if (certCustomQr) {
      qrBox.innerHTML = `<img src="${certCustomQr}" alt="QR Code" />`;
    } else {
      qrBox.innerHTML = "";
      if (window.QRCode) {
        new QRCode(qrBox, { text: `MCEC-CERT|${regNo}|${certNo}|${name}|${course}|${grade}`, width: 96, height: 96 });
      }
    }
  }
}

async function handleCertImageUpload(input, kind) {
  const dataUrl = await fileToDataUrl(input);
  if (!dataUrl) return;
  if (kind === "photo") {
    certCustomPhoto = dataUrl;
    const photoEl = document.getElementById("certPhoto");
    if (photoEl) photoEl.src = dataUrl;
  } else if (kind === "qr") {
    certCustomQr = dataUrl;
    updateCertificatePreview();
  } else if (kind === "wm") {
    const wmBox = document.getElementById("certCenterWatermark");
    if (wmBox) {
      wmBox.style.border = "none";
      wmBox.innerHTML = `<img src="${dataUrl}" alt="Watermark Logo" />`;
    }
  }
}

function printOfficialCertificate() {
  updateCertificatePreview();
  window.print();
}

const _origRenderCertificate = renderCertificate;
renderCertificate = function() { syncCertificateFromStudent(); };

// ---------- Integrated Official A4 Statement of Marks Card Sync ----------
let mcCustomPhoto = "";
let mcCustomQr = "";
let mcSubjects = [
  { code: "MCEC-101", name: "Fundamentals & Operating System", max: 100, theory: 50, practical: 38 },
  { code: "MCEC-102", name: "MS Office / Tally Prime / DTP", max: 100, theory: 52, practical: 40 },
  { code: "MCEC-103", name: "Practical Lab Examination", max: 100, theory: 45, practical: 50 },
  { code: "MCEC-104", name: "Internet, Viva & Project", max: 100, theory: 44, practical: 45 }
];

function initMcWatermarkLines() {
  const wm = document.getElementById("mcWatermarkBg");
  if (!wm || wm.dataset.ready) return;
  const rowText = "Maruthi Computer Education Center  •  ".repeat(6);
  let html = "";
  for (let i = 0; i < 46; i++) {
    html += `<div class="wm-line">${i % 2 === 1 ? "   " : ""}${rowText}</div>`;
  }
  wm.innerHTML = html;
  wm.dataset.ready = "1";
}

function renderMcBarcode(codeStr) {
  const svg = document.getElementById("mcBarcodeSvg");
  const label = document.getElementById("mcBarcodeText");
  if (!svg || !label) return;
  const clean = String(codeStr || "2026041903").toUpperCase().replace(/[^A-Z0-9\-\.\ \$\/\+\%]/g, "");
  label.textContent = `*${clean}*`;
  const patterns = {
    "0":"101001101101","1":"110100101011","2":"101100101011","3":"110110010101",
    "4":"101001101011","5":"110100110101","6":"101100110101","7":"101001011011",
    "8":"110100101101","9":"101100101101","A":"110101001011","B":"101101001011",
    "C":"110110100101","D":"101011001011","E":"110101100101","F":"101101100101",
    "G":"101010011011","H":"110101001101","I":"101101001101","J":"101011001101",
    "K":"110101010011","L":"101101010011","M":"110110101001","N":"101011010011",
    "O":"110101101001","P":"101101101001","Q":"101010110011","R":"110101011001",
    "S":"101101011001","T":"101011011001","U":"110010101011","V":"100110101011",
    "W":"110011010101","X":"100101101011","Y":"110010110101","Z":"100110110101",
    "-":"100101011011",".":"110010101101"," ":"100110101101","*":"100101101101"
  };
  const seq = `*${clean}*`;
  let bits = "";
  for (const ch of seq) bits += (patterns[ch] || patterns["0"]) + "0";
  svg.setAttribute("viewBox", `0 0 ${bits.length} 32`);
  let rects = `<rect width="${bits.length}" height="32" fill="#ffffff"/>`;
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === "1") rects += `<rect x="${i}" y="0" width="1" height="32" fill="#000000"/>`;
  }
  svg.innerHTML = rects;
}

function renderMcSubjectsEditor() {
  const list = document.getElementById("mcSubjectsEditorList");
  if (!list) return;
  list.innerHTML = "";
  mcSubjects.forEach((sub, idx) => {
    const div = document.createElement("div");
    div.className = "mc-subject-item";
    div.innerHTML = `
      <div class="mc-subject-top">
        <input type="text" value="${escapeHtml(sub.code)}" placeholder="Code" oninput="updateMcSubject(${idx},'code',this.value)" style="max-width:78px;">
        <input type="text" value="${escapeHtml(sub.name)}" placeholder="Subject Name" oninput="updateMcSubject(${idx},'name',this.value)">
        <button type="button" class="mc-btn-mini mc-btn-del" onclick="deleteMcSubject(${idx})">&times;</button>
      </div>
      <div class="mc-subject-marks">
        <input type="number" value="${sub.max}" title="Max" oninput="updateMcSubject(${idx},'max',this.value)">
        <input type="number" value="${sub.theory}" title="Theory" oninput="updateMcSubject(${idx},'theory',this.value)">
        <input type="number" value="${sub.practical}" title="Practical" oninput="updateMcSubject(${idx},'practical',this.value)">
        <input type="text" value="${(Number(sub.theory)||0)+(Number(sub.practical)||0)}" readonly style="background:#e2e8f0;">
      </div>
    `;
    list.appendChild(div);
  });
  renderMcTable();
}

function updateMcSubject(idx, key, val) {
  mcSubjects[idx][key] = (key === "code" || key === "name") ? val : (Number(val) || 0);
  renderMcSubjectsEditor();
}

function addMcSubjectRow() {
  mcSubjects.push({ code: `MCEC-10${mcSubjects.length + 1}`, name: "New Module", max: 100, theory: 40, practical: 40 });
  renderMcSubjectsEditor();
}

function deleteMcSubject(idx) {
  if (mcSubjects.length <= 1) return;
  mcSubjects.splice(idx, 1);
  renderMcSubjectsEditor();
}

function renderMcTable() {
  const tbody = document.getElementById("mcTableBody");
  if (!tbody) return;
  let html = "", sumMax = 0, sumTh = 0, sumPr = 0, sumTot = 0;

  mcSubjects.forEach((s, i) => {
    const maxM = Number(s.max) || 0;
    const th = Number(s.theory) || 0;
    const pr = Number(s.practical) || 0;
    const tot = th + pr;
    sumMax += maxM; sumTh += th; sumPr += pr; sumTot += tot;
    html += `
      <tr>
        <td class="col-center">${i + 1}</td>
        <td class="col-code">${escapeHtml(s.code)}</td>
        <td>${escapeHtml(s.name)}</td>
        <td class="col-center">${maxM}</td>
        <td class="col-center">${th}</td>
        <td class="col-center">${pr}</td>
        <td class="col-center" style="font-weight:900;">${tot}</td>
      </tr>
    `;
  });

  html += `
    <tr class="summary-row">
      <td colspan="3" style="text-align:right;padding-right:10px;">TOTAL MARKS</td>
      <td class="col-center">${sumMax}</td>
      <td class="col-center">${sumTh}</td>
      <td class="col-center">${sumPr}</td>
      <td class="col-center">${sumTot}</td>
    </tr>
  `;
  tbody.innerHTML = html;

  const pct = sumMax > 0 ? (sumTot / sumMax) * 100 : 0;
  const gtEl = document.getElementById("mcGrandTotal");
  const pctEl = document.getElementById("mcPct");
  const resEl = document.getElementById("mcResultText");
  const gradeInp = document.getElementById("mcInGrade");
  const gradeOut = document.getElementById("mcGrade");

  if (gtEl) gtEl.textContent = `${sumTot} / ${sumMax}`;
  if (pctEl) pctEl.textContent = `${pct.toFixed(2)}%`;

  let autoGrade = "C", res = "PASS";
  if (pct >= 75) { autoGrade = "A"; res = "DISTINCTION"; }
  else if (pct >= 65) { autoGrade = "B"; res = "FIRST CLASS"; }
  else if (pct >= 50) { autoGrade = "C"; res = "SECOND CLASS"; }
  else { autoGrade = "F"; res = "FAIL"; }

  if (gradeInp && !gradeInp.dataset.manual) gradeInp.value = autoGrade;
  if (gradeOut) gradeOut.textContent = (gradeInp && gradeInp.value) || autoGrade;
  if (resEl) {
    resEl.textContent = res;
    resEl.style.color = pct >= 50 ? "#15803d" : "#dc2626";
  }
}

function syncMarksCardFromStudent() {
  initMcWatermarkLines();
  const sel = document.getElementById("mcStudentSelect");
  const reg = sel ? sel.value : "";
  const s = students.find(x => x.regNo === reg) || students[0];
  if (!s) return;
  mcCustomPhoto = "";
  mcCustomQr = "";

  const m = s.marks || { sub1: 0, sub2: 0, sub3: 0, sub4: 0 };
  const splitMarks = (val) => {
    const n = Number(val || 0);
    const th = Math.round(n * 0.55);
    return { theory: th, practical: Math.max(0, n - th) };
  };
  const s1 = splitMarks(m.sub1);
  const s2 = splitMarks(m.sub2);
  const s3 = splitMarks(m.sub3);
  const s4 = splitMarks(m.sub4);

  mcSubjects = [
    { code: "MCEC-101", name: "Fundamentals & Operating System", max: 100, theory: s1.theory, practical: s1.practical },
    { code: "MCEC-102", name: "MS Office / Tally Prime / DTP", max: 100, theory: s2.theory, practical: s2.practical },
    { code: "MCEC-103", name: "Practical Lab Examination", max: 100, theory: s3.theory, practical: s3.practical },
    { code: "MCEC-104", name: "Internet, Viva & Project", max: 100, theory: s4.theory, practical: s4.practical }
  ];

  const issueDate = s.issueDate || new Date().toISOString().slice(0, 10);
  const duration = s.admissionDate ? `${s.admissionDate} TO ${issueDate}` : `2026-01-01 TO ${issueDate}`;
  const certNo = s.certNo || ("CERT" + String(s.regNo || "").replace(/\D/g, "") || "2026041903");
  const msNo = s.marksSheetNo || ("MS-" + String(s.regNo || "202601"));

  const gradeInp = document.getElementById("mcInGrade");
  if (gradeInp) delete gradeInp.dataset.manual;

  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setVal("mcInRegNo", s.regNo);
  setVal("mcInMsNo", msNo);
  setVal("mcInCertNo", certNo);
  setVal("mcInName", s.name);
  setVal("mcInFather", s.fatherName || "-");
  setVal("mcInCourse", s.course);
  setVal("mcInDuration", duration);
  setVal("mcInDate", issueDate);

  const photoEl = document.getElementById("mcPhoto");
  if (photoEl) photoEl.src = s.photo || AVATAR_SVG;

  renderMcSubjectsEditor();
  applyMcPhotoPosition();
  updateMarksCardPreview();
}

function resetMarksCardOverride() { syncMarksCardFromStudent(); }

function updateMarksCardPreview() {
  initMcWatermarkLines();
  const regNo = (document.getElementById("mcInRegNo") || {}).value || "";
  const msNo = (document.getElementById("mcInMsNo") || {}).value || "";
  const certNo = (document.getElementById("mcInCertNo") || {}).value || "";
  const name = (document.getElementById("mcInName") || {}).value || "";
  const father = (document.getElementById("mcInFather") || {}).value || "";
  const course = (document.getElementById("mcInCourse") || {}).value || "";
  const duration = (document.getElementById("mcInDuration") || {}).value || "";
  const grade = (document.getElementById("mcInGrade") || {}).value || "";
  const dateVal = (document.getElementById("mcInDate") || {}).value || "";

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt("mcOutRegNo", regNo);
  setTxt("mcOutMsNo", msNo);
  setTxt("mcOutCertNo", certNo);
  setTxt("mcOutName", name);
  setTxt("mcOutFather", father);
  setTxt("mcOutCourse", course);
  setTxt("mcOutDuration", duration);
  setTxt("mcGrade", grade);
  setTxt("mcOutDate", dateVal);

  renderMcBarcode(certNo || msNo);
  renderMcTable();

  const qrBox = document.getElementById("mcQr");
  if (qrBox) {
    if (mcCustomQr) {
      qrBox.innerHTML = `<img src="${mcCustomQr}" alt="QR Code" />`;
    } else {
      qrBox.innerHTML = "";
      if (window.QRCode) {
        new QRCode(qrBox, { text: `MCEC-MARKS|${regNo}|${msNo}|${name}|${grade}`, width: 76, height: 76 });
      }
    }
  }
}

async function handleMcImageUpload(input, kind) {
  const dataUrl = await fileToDataUrl(input);
  if (!dataUrl) return;
  if (kind === "photo") {
    mcCustomPhoto = dataUrl;
    const photoEl = document.getElementById("mcPhoto");
    if (photoEl) photoEl.src = dataUrl;
  } else if (kind === "qr") {
    mcCustomQr = dataUrl;
    updateMarksCardPreview();
  } else if (kind === "wm") {
    const wmBox = document.getElementById("mcCenterWatermark");
    if (wmBox) {
      wmBox.style.border = "none";
      wmBox.innerHTML = `<img src="${dataUrl}" alt="Watermark Logo" />`;
    }
  }
}

function applyMcPhotoPosition() {
  const sel = document.getElementById("mcPhotoPosSelect");
  const wrapper = document.getElementById("mcMetaWrapper");
  const photoBox = document.getElementById("mcPhotoContainer");
  const bottomRight = document.getElementById("mcBottomRight");
  if (!sel || !wrapper || !photoBox || !bottomRight) return;
  const pos = sel.value;
  if (pos === "top-right") {
    wrapper.style.flexDirection = "row";
    if (photoBox.parentElement !== wrapper) wrapper.appendChild(photoBox);
  } else if (pos === "top-left") {
    wrapper.style.flexDirection = "row-reverse";
    if (photoBox.parentElement !== wrapper) wrapper.appendChild(photoBox);
  } else {
    bottomRight.insertBefore(photoBox, bottomRight.firstChild);
  }
}

function printOfficialMarksCard() {
  updateMarksCardPreview();
  window.print();
}

const _origRenderMarksCard = renderMarksCard;
renderMarksCard = function() { syncMarksCardFromStudent(); };

// ---------- Courses & Course Fees Management ----------
const DEFAULT_COURSES = [
  { id: 1, name: "Basic Computer & MS Office", duration: "3 Months", fee: 3500 },
  { id: 2, name: "Tally Prime with GST", duration: "3 Months", fee: 5000 },
  { id: 3, name: "DCA", duration: "6 Months", fee: 8000 },
  { id: 4, name: "PGDCA", duration: "12 Months", fee: 14000 },
  { id: 5, name: "DTP", duration: "3 Months", fee: 4500 },
  { id: 6, name: "Programming", duration: "6 Months", fee: 10000 },
  { id: 7, name: "Nudi / Typing", duration: "2 Months", fee: 2500 }
];

let courses = JSON.parse(localStorage.getItem("mcec_v4_courses")) || DEFAULT_COURSES;
function saveCourses() { localStorage.setItem("mcec_v4_courses", JSON.stringify(courses)); }

function populateCourseDropdown() {
  const sel = document.getElementById("admCourse");
  if (!sel) return;
  const currentVal = sel.value;
  sel.innerHTML = courses.map(c =>
    `<option value="${escapeHtml(c.name)}" data-fee="${Number(c.fee || 0)}">${escapeHtml(c.name)}${c.fee ? ` (₹${Number(c.fee).toLocaleString("en-IN")})` : ""}</option>`
  ).join("");
  if (currentVal && courses.some(c => c.name === currentVal)) sel.value = currentVal;
  autoFillCourseFee();
}

function autoFillCourseFee() {
  const sel = document.getElementById("admCourse");
  const feeInput = document.getElementById("admFee");
  if (!sel || !feeInput) return;
  const found = courses.find(c => c.name === sel.value);
  if (found && found.fee > 0) feeInput.value = found.fee;
}

function renderCourses() {
  const tbody = document.getElementById("coursesTableBody");
  if (!tbody) return;
  if (!courses.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#64748b;">No courses added yet. Add a course above.</td></tr>`;
    populateCourseDropdown();
    return;
  }
  tbody.innerHTML = courses.map((c, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td><b>${escapeHtml(c.name)}</b></td>
      <td>${escapeHtml(c.duration || "-")}</td>
      <td>${c.fee > 0 ? `<b>₹${Number(c.fee).toLocaleString("en-IN")}</b>` : `<span class="pill pill-red">No Fee Set</span>`}</td>
      <td>
        <button class="btn-secondary btn-sm" onclick="editCourseFee(${c.id})">Create / Edit Fee</button>
        ${c.fee > 0 ? `<button class="btn-danger btn-sm" onclick="deleteCourseFee(${c.id})">Del Fee</button>` : ""}
      </td>
      <td>
        <button class="btn-danger btn-sm" onclick="deleteCourse(${c.id})">Delete Course</button>
      </td>
    </tr>
  `).join("");
  populateCourseDropdown();
}

function addCourse(e) {
  e.preventDefault();
  const name = document.getElementById("newCourseName").value.trim();
  const duration = document.getElementById("newCourseDuration").value.trim() || "-";
  const fee = Number(document.getElementById("newCourseFee").value || 0);
  if (!name) return alert("Please enter a course name.");
  if (courses.some(c => c.name.toLowerCase() === name.toLowerCase())) return alert("This course already exists!");
  courses.push({ id: Date.now(), name, duration, fee });
  saveCourses();
  e.target.reset();
  renderCourses();
  alert(`Course "${name}" added with fee ₹${fee.toLocaleString("en-IN")}!`);
}

function editCourseFee(id) {
  const c = courses.find(x => x.id === id);
  if (!c) return;
  const val = prompt(`Enter Course Fee (₹) for "${c.name}":`, c.fee || 0);
  if (val === null) return;
  const num = Number(val);
  if (isNaN(num) || num < 0) return alert("Please enter a valid fee amount.");
  c.fee = num;
  saveCourses();
  renderCourses();
  alert(`Fee updated for "${c.name}" to ₹${num.toLocaleString("en-IN")}`);
}

function deleteCourseFee(id) {
  const c = courses.find(x => x.id === id);
  if (!c) return;
  if (!confirm(`Delete fee for "${c.name}"? (Sets fee to ₹0)`)) return;
  c.fee = 0;
  saveCourses();
  renderCourses();
}

function deleteCourse(id) {
  const c = courses.find(x => x.id === id);
  if (!c) return;
  if (!confirm(`Delete course "${c.name}" permanently?`)) return;
  courses = courses.filter(x => x.id !== id);
  saveCourses();
  renderCourses();
}

const _origRenderAll = renderAll;
renderAll = function() { _origRenderAll(); renderCourses(); };
populateCourseDropdown();

document.addEventListener("click", (e) => {
  if (window.innerWidth > 768) return;
  const navItem = e.target.closest(".sidebar a, .sidebar button, .nav-menu a, .nav-menu button, [class*='nav'] li");
  if (!navItem) return;
  setTimeout(() => {
    document.querySelectorAll(".table-wrap, .table-responsive, table").forEach(el => { el.scrollLeft = 0; });
    const main = document.querySelector(".main-content, .content, main");
    if (main) main.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 120);
});

// ---------- Branch -> Admin Fees Remittance ----------
let feeRemittances = JSON.parse(localStorage.getItem("mcec_v5_fee_remittances")) || [];
function saveRemittancesLocal() { localStorage.setItem("mcec_v5_fee_remittances", JSON.stringify(feeRemittances)); }

function populateRemitStudentSelect() {
  const sel = document.getElementById("remitStudentSelect");
  if (!sel) return;
  sel.innerHTML = getVisibleStudentsForCurrentUser().map(s =>
    `<option value="${escapeHtml(s.regNo)}">${escapeHtml(s.regNo)} - ${escapeHtml(s.name)} (Bal: ₹${Math.max(0, Number(s.totalFee||0) - Number(s.paidFee||0))})</option>`
  ).join("");
  const dt = document.getElementById("remitDate");
  if (dt && !dt.value) dt.value = new Date().toISOString().slice(0, 10);
}

function onRemitStudentChange() {
  const reg = (document.getElementById("remitStudentSelect") || {}).value;
  const s = students.find(x => x.regNo === reg);
  const amtEl = document.getElementById("remitAmount");
  if (s && amtEl && !amtEl.value) {
    const bal = Math.max(0, Number(s.totalFee || 0) - Number(s.paidFee || 0));
    if (bal > 0) amtEl.value = bal;
  }
}

async function submitBranchFeeRemittance(e) {
  e.preventDefault();
  if (!currentUser) return alert("Please login first.");
  const regNo = document.getElementById("remitStudentSelect").value;
  const st = students.find(x => x.regNo === regNo);
  const amount = Number(document.getElementById("remitAmount").value || 0);
  const billNo = document.getElementById("remitBillNo").value.trim();
  const date = document.getElementById("remitDate").value || new Date().toISOString().slice(0, 10);
  const remarks = document.getElementById("remitRemarks").value.trim();
  const fileInput = document.getElementById("remitBillFile");
  const file = fileInput.files && fileInput.files[0];

  if (!st || amount <= 0 || !billNo || !file) return alert("Please select student, amount, bill no, and upload bill file.");

  const billDataUrl = await fileToDataUrl(fileInput);
  const branchName = currentUser.role === "subbranch" ? currentUser.name : (st.branch || "Branch");

  const entry = {
    id: "REM_" + Date.now(), date, branch: branchName,
    branchCode: currentUser.role === "subbranch" ? currentUser.name : (st.branch || "SUB01"),
    regNo: st.regNo, studentName: st.name, course: st.course, billNo, amount, remarks,
    billFileName: file.name, billFileType: file.type || "application/octet-stream",
    billDataUrl, status: "Sent to Admin", sentAt: new Date().toISOString(), receivedAt: ""
  };

  feeRemittances.unshift(entry);
  saveRemittancesLocal();

  if (supabaseClient) {
    try {
      await supabaseClient.from("portal_settings").upsert({
        key: "fee_remittances_v5", value_json: feeRemittances, updated_at: new Date().toISOString()
      });
    } catch (_) {}
  }

  e.target.reset();
  populateRemitStudentSelect();
  renderFeeRemittances();
  alert(`Bill ${billNo} (₹${amount}) sent to Admin Login!`);
}

function markRemittanceReceived(id) {
  const item = feeRemittances.find(r => r.id === id);
  if (!item) return;
  item.status = "Admin Received";
  item.receivedAt = new Date().toLocaleString("en-IN");
  if (!item.feeCredited) {
    const st = students.find(s => s.regNo === item.regNo);
    if (st) {
      st.paidFee = Number(st.paidFee || 0) + Number(item.amount || 0);
      item.feeCredited = true;
      saveLocal();
    }
  }
  saveRemittancesLocal();
  renderAll();
  alert(`Marked Bill ${item.billNo} as Admin Received!`);
}

function openBillModal(id) {
  const item = feeRemittances.find(r => r.id === id);
  if (!item || !item.billDataUrl) return alert("Bill file not available.");
  const modal = document.getElementById("billPreviewModal");
  const title = document.getElementById("billPreviewTitle");
  const body = document.getElementById("billPreviewBody");
  title.textContent = `Bill No: ${item.billNo} — ${item.studentName} (${item.regNo})`;
  if (item.billFileType.startsWith("image/") || item.billDataUrl.startsWith("data:image/")) {
    body.innerHTML = `<img src="${item.billDataUrl}" style="max-width:100%;border:1px solid #cbd5e1;border-radius:6px;" />`;
  } else {
    body.innerHTML = `<iframe src="${item.billDataUrl}" style="width:100%;height:60vh;border:0;"></iframe>`;
  }
  modal.classList.remove("hidden");
}

function closeBillModal() {
  const modal = document.getElementById("billPreviewModal");
  if (modal) modal.classList.add("hidden");
}

function renderFeeRemittances() {
  const role = currentUser ? currentUser.role : "";
  const branchCard = document.getElementById("branchFeeRemitCard");
  const branchHistCard = document.getElementById("branchFeeHistoryCard");
  const adminCard = document.getElementById("adminFeeRemitCard");

  if (branchCard) branchCard.classList.toggle("hidden", role !== "subbranch");
  if (branchHistCard) branchHistCard.classList.toggle("hidden", role !== "subbranch");
  if (adminCard) adminCard.classList.toggle("hidden", role !== "admin");

  populateRemitStudentSelect();

  const tbody = document.getElementById("feeRemittancesBody");
  if (tbody) {
    const stFilter = (document.getElementById("remitStatusFilter") || {}).value || "";
    const q = ((document.getElementById("remitSearch") || {}).value || "").toLowerCase();
    const activeRegSet = new Set((students || []).map(s => String(s.regNo || "").trim().toLowerCase()));
    const rows = feeRemittances.filter(r => {
      const rReg = String(r.regNo || "").trim().toLowerCase();
      if (rReg && !activeRegSet.has(rReg)) return false;
      const mSt = !stFilter || r.status === stFilter;
      const mQ = !q || String(r.billNo || "").toLowerCase().includes(q) || String(r.branch || "").toLowerCase().includes(q) || String(r.studentName || "").toLowerCase().includes(q) || String(r.regNo || "").toLowerCase().includes(q);
      return mSt && mQ;
    });
    const isAdminRemit = currentUser && currentUser.role === "admin";
    tbody.innerHTML = rows.length ? rows.map(r => {
      const isRecv = r.status === "Admin Received";
      const pillCls = isRecv ? "pill-green" : "pill-amber";
      const billBtn = r.billDataUrl ? `<button class="btn-secondary btn-sm" onclick="openBillModal('${escapeHtml(r.id)}')">View Bill</button> <a class="btn-secondary btn-sm" href="${r.billDataUrl}" download="${escapeHtml(r.billNo || 'bill')}">DL</a>` : "-";
      const delBtn = isAdminRemit ? `<button class="btn-danger btn-sm" onclick="deleteRemittance('${escapeHtml(r.id)}')">Delete</button>` : "-";
      return `<tr>
        <td>${escapeHtml(r.date)}</td><td><b>${escapeHtml(r.branch)}</b></td>
        <td>${escapeHtml(r.studentName)}<br><small>${escapeHtml(r.regNo)}</small></td>
        <td><b>${escapeHtml(r.billNo)}</b></td><td><b>₹${Number(r.amount || 0).toLocaleString("en-IN")}</b></td>
        <td>${billBtn}</td><td><span class="pill ${pillCls}">${escapeHtml(r.status)}</span>${r.receivedAt ? `<br><small>${escapeHtml(r.receivedAt)}</small>` : ""}</td>
        <td>${isRecv ? `<span class="pill pill-green">Received</span>` : `<button class="btn-primary btn-sm" onclick="markRemittanceReceived('${escapeHtml(r.id)}')">Mark Admin Received</button>`}</td>
        <td>${delBtn}</td>
      </tr>`;
    }).join("") : `<tr><td colspan="9" style="text-align:center;color:#64748b;">No fee remittances from branch offices yet.</td></tr>`;
  }

  const bBody = document.getElementById("branchFeeHistoryBody");
  if (bBody) {
    const myRows = feeRemittances.filter(r => !currentUser || r.branch === currentUser.name);
    bBody.innerHTML = myRows.length ? myRows.map(r => {
      const isRecv = r.status === "Admin Received";
      const billBtn = r.billDataUrl ? `<button class="btn-secondary btn-sm" onclick="openBillModal('${escapeHtml(r.id)}')">View Bill</button>` : "-";
      return `<tr>
        <td>${escapeHtml(r.date)}</td><td>${escapeHtml(r.studentName)} (${escapeHtml(r.regNo)})</td>
        <td><b>${escapeHtml(r.billNo)}</b></td><td><b>₹${Number(r.amount || 0).toLocaleString("en-IN")}</b></td>
        <td>${billBtn}</td><td><span class="pill ${isRecv ? "pill-green" : "pill-amber"}">${escapeHtml(r.status)}</span></td>
        <td>${escapeHtml(r.receivedAt || "-")}</td>
      </tr>`;
    }).join("") : `<tr><td colspan="7" style="text-align:center;color:#64748b;">No remittances sent yet.</td></tr>`;
  }
}

const _origRenderFees = renderFees;
renderFees = function() { _origRenderFees(); renderFeeRemittances(); };

// ---------- Admin Expenses Entry, Edit, Delete & Dashboard ----------
let expenses = JSON.parse(localStorage.getItem("mcec_v5_expenses")) || [
  { id: "EXP_1", date: "2026-12-01", voucher: "EXP-001", category: "Rent", title: "Center Building Rent", branch: "Main", mode: "Bank Transfer", amount: 4500 },
  { id: "EXP_2", date: "2026-12-05", voucher: "EXP-002", category: "Electricity", title: "BESCOM Electricity Bill", branch: "Main", mode: "UPI", amount: 950 }
];
function saveExpensesLocal() { localStorage.setItem("mcec_v5_expenses", JSON.stringify(expenses)); }

function getFinanceTotals() {
  const totalIncome = students.reduce((s, x) => s + Number(x.paidFee || 0), 0);
  const totalFees = students.reduce((s, x) => s + Number(x.totalFee || 0), 0);
  const pendingFees = Math.max(0, totalFees - totalIncome);
  const totalExpenses = expenses.reduce((s, x) => s + Number(x.amount || 0), 0);
  const netBalance = totalIncome - totalExpenses;
  return { totalIncome, totalFees, pendingFees, totalExpenses, netBalance };
}

function renderDashboardFinance() {
  const { totalIncome, pendingFees, totalExpenses, netBalance } = getFinanceTotals();
  const fmt = n => "₹" + Number(n || 0).toLocaleString("en-IN");
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt("statTotalIncome", fmt(totalIncome));
  setTxt("statTotalExpenses", fmt(totalExpenses));
  setTxt("statNetBalance", fmt(netBalance));
  setTxt("dashIncomeVal", fmt(totalIncome));
  setTxt("dashExpenseVal", fmt(totalExpenses));
  setTxt("dashNetVal", fmt(netBalance));
  setTxt("dashPendingVal", fmt(pendingFees));
  setTxt("expTabIncome", fmt(totalIncome));
  setTxt("expTabTotal", fmt(totalExpenses));
  setTxt("expTabBalance", fmt(netBalance));

  const catFilter = (document.getElementById("dashExpCatFilter") || {}).value || "";
  const tbody = document.getElementById("dashExpenseSummaryBody");
  if (!tbody) return;
  const grouped = {};
  expenses.filter(e => !catFilter || e.category === catFilter).forEach(e => {
    const k = e.category || "Other";
    if (!grouped[k]) grouped[k] = { count: 0, sum: 0 };
    grouped[k].count += 1;
    grouped[k].sum += Number(e.amount || 0);
  });
  const rows = Object.entries(grouped);
  tbody.innerHTML = rows.length ? rows.map(([cat, info]) => `
    <tr><td><b>${escapeHtml(cat)}</b></td><td>${info.count}</td><td><b>${fmt(info.sum)}</b></td></tr>
  `).join("") : `<tr><td colspan="3" style="text-align:center;color:#64748b;">No expense entries for selected filter.</td></tr>`;
}

function initExpenseFormDefaults() {
  const dt = document.getElementById("expDate");
  if (dt && !dt.value) dt.value = new Date().toISOString().slice(0, 10);
  const card = document.getElementById("adminExpenseFormCard");
  if (card && currentUser) card.classList.toggle("hidden", currentUser.role !== "admin");
}

async function saveExpenseEntry(e) {
  e.preventDefault();
  if (!currentUser || currentUser.role !== "admin") return alert("Only Admin can add or edit expenses.");
  const editId = document.getElementById("expEditId").value;
  const entry = {
    id: editId || ("EXP_" + Date.now()),
    date: document.getElementById("expDate").value || new Date().toISOString().slice(0, 10),
    category: document.getElementById("expCategory").value,
    title: document.getElementById("expTitle").value.trim(),
    amount: Number(document.getElementById("expAmount").value || 0),
    mode: document.getElementById("expMode").value,
    voucher: document.getElementById("expVoucher").value.trim() || "-",
    branch: document.getElementById("expBranch").value.trim() || "Main"
  };
  if (!entry.title || entry.amount <= 0) return alert("Enter valid expense title and amount.");
  if (editId) {
    const idx = expenses.findIndex(x => x.id === editId);
    if (idx >= 0) expenses[idx] = entry;
  } else expenses.unshift(entry);
  saveExpensesLocal();
  if (supabaseClient) {
    try { await supabaseClient.from("portal_settings").upsert({ key: "expenses_v5", value_json: expenses, updated_at: new Date().toISOString() }); } catch (_) {}
  }
  cancelExpenseEdit();
  renderAll();
  alert(editId ? "Expense updated!" : "Expense created!");
}

function editExpenseEntry(id) {
  if (!currentUser || currentUser.role !== "admin") return alert("Only Admin can edit expenses.");
  const item = expenses.find(x => x.id === id);
  if (!item) return;
  document.getElementById("expEditId").value = item.id;
  document.getElementById("expDate").value = item.date || "";
  document.getElementById("expCategory").value = item.category || "Other";
  document.getElementById("expTitle").value = item.title || "";
  document.getElementById("expAmount").value = item.amount || 0;
  document.getElementById("expMode").value = item.mode || "Cash";
  document.getElementById("expVoucher").value = item.voucher || "";
  document.getElementById("expBranch").value = item.branch || "Main";
  document.getElementById("expenseFormTitle").textContent = "Edit Expense Entry";
  document.getElementById("expSubmitBtn").textContent = "Update Expense";
  document.getElementById("expCancelEditBtn").classList.remove("hidden");
  document.getElementById("adminExpenseFormCard").scrollIntoView({ behavior: "smooth", block: "start" });
}

function cancelExpenseEdit() {
  const form = document.getElementById("expenseForm");
  if (form) form.reset();
  document.getElementById("expEditId").value = "";
  document.getElementById("expenseFormTitle").textContent = "Create New Expense Entry";
  document.getElementById("expSubmitBtn").textContent = "+ Create Expense";
  document.getElementById("expCancelEditBtn").classList.add("hidden");
  const dt = document.getElementById("expDate");
  if (dt) dt.value = new Date().toISOString().slice(0, 10);
}

function deleteExpenseEntry(id) {
  if (!currentUser || currentUser.role !== "admin") return alert("Only Admin can delete expenses.");
  if (!confirm("Delete this expense entry?")) return;
  expenses = expenses.filter(x => x.id !== id);
  saveExpensesLocal();
  renderAll();
}

function renderExpenses() {
  initExpenseFormDefaults();
  const tbody = document.getElementById("expensesTableBody");
  if (!tbody) return;
  const q = ((document.getElementById("expSearch") || {}).value || "").toLowerCase();
  const cat = ((document.getElementById("expFilterCat") || {}).value || "");
  const isAdmin = currentUser && currentUser.role === "admin";
  const rows = expenses.filter(e => {
    const mCat = !cat || e.category === cat;
    const mQ = !q || String(e.title || "").toLowerCase().includes(q) || String(e.voucher || "").toLowerCase().includes(q) || String(e.branch || "").toLowerCase().includes(q);
    return mCat && mQ;
  });
  tbody.innerHTML = rows.length ? rows.map(e => `
    <tr>
      <td>${escapeHtml(e.date)}</td><td>${escapeHtml(e.voucher || "-")}</td>
      <td><span class="pill pill-amber">${escapeHtml(e.category)}</span></td>
      <td><b>${escapeHtml(e.title)}</b></td><td>${escapeHtml(e.branch || "Main")}</td>
      <td>${escapeHtml(e.mode || "Cash")}</td><td><b>₹${Number(e.amount || 0).toLocaleString("en-IN")}</b></td>
      <td>${isAdmin ? `<button class="btn-secondary btn-sm" onclick="editExpenseEntry('${escapeHtml(e.id)}')">Edit</button> <button class="btn-danger btn-sm" onclick="deleteExpenseEntry('${escapeHtml(e.id)}')">Del</button>` : `<span class="hint">View Only</span>`}</td>
    </tr>
  `).join("") : `<tr><td colspan="8" style="text-align:center;color:#64748b;">No expenses recorded yet.</td></tr>`;
}

renderFees = function() {
  const q = (document.getElementById("feeSearch").value || "").toLowerCase();
  const tbody = document.getElementById("feeTableBody");
  const isAdmin = currentUser && currentUser.role === "admin";
  if (tbody) {
    tbody.innerHTML = "";
    getVisibleStudentsForCurrentUser().filter(s => !q || s.name.toLowerCase().includes(q) || s.regNo.toLowerCase().includes(q))
      .forEach(s => {
        const totalFee = Number(s.totalFee || 0);
        const paidFee = Number(s.paidFee || 0);
        const bal = totalFee - paidFee;
        const st = bal <= 0 ? "Paid" : (paidFee > 0 ? "Partial" : "Pending");
        const cls = bal <= 0 ? "pill-green" : (paidFee > 0 ? "pill-amber" : "pill-red");
        const adminBtns = isAdmin ? `<button class="btn-secondary btn-sm" onclick="openEditFeeModal('${escapeHtml(s.regNo)}')">Edit</button> <button class="btn-danger btn-sm" onclick="deleteFeeEntry('${escapeHtml(s.regNo)}')">Del</button>` : "";
        tbody.innerHTML += `<tr>
          <td>${escapeHtml(s.regNo)}</td><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.course)}</td>
          <td>₹${totalFee.toLocaleString("en-IN")}</td><td>₹${paidFee.toLocaleString("en-IN")}</td><td>₹${bal.toLocaleString("en-IN")}</td>
          <td><span class="pill ${cls}">${st}</span></td>
          <td><button class="btn-primary btn-sm" onclick="payFee('${escapeHtml(s.regNo)}')">Pay</button> ${adminBtns}</td>
        </tr>`;
      });
  }
  renderFeeRemittances();
};

function openEditFeeModal(regNo) {
  if (!currentUser || currentUser.role !== "admin") return alert("Only Admin can edit fees.");
  const s = students.find(x => x.regNo === regNo);
  if (!s) return;
  document.getElementById("editFeeRegNo").value = s.regNo;
  document.getElementById("editFeeStudentLabel").value = `${s.regNo} - ${s.name}`;
  document.getElementById("editFeeTotal").value = Number(s.totalFee || 0);
  document.getElementById("editFeePaid").value = Number(s.paidFee || 0);
  document.getElementById("editFeeModal").classList.remove("hidden");
}

function closeEditFeeModal() {
  const m = document.getElementById("editFeeModal");
  if (m) m.classList.add("hidden");
}

async function saveEditedFee(e) {
  e.preventDefault();
  if (!currentUser || currentUser.role !== "admin") return alert("Only Admin can edit fees.");
  const regNo = document.getElementById("editFeeRegNo").value;
  const s = students.find(x => x.regNo === regNo);
  if (!s) return;
  s.totalFee = Math.max(0, Number(document.getElementById("editFeeTotal").value || 0));
  s.paidFee = Math.max(0, Number(document.getElementById("editFeePaid").value || 0));
  saveLocal();
  if (supabaseClient) {
    try {
      await supabaseClient.from("students").upsert({
        reg_no: s.regNo, name: s.name, father_name: s.fatherName,
        course: s.course, phone: s.phone, total_fee: s.totalFee,
        paid_fee: s.paidFee, exam_status: s.examStatus,
        course_status: s.courseStatus, marks_card_status: s.marksCardStatus,
        data_json: s
      });
    } catch (_) {}
  }
  closeEditFeeModal();
  renderAll();
  alert(`Fees updated for ${s.name} (${s.regNo})!`);
}

function deleteFeeEntry(regNo) {
  if (!currentUser || currentUser.role !== "admin") return alert("Only Admin can delete fee entries.");
  const s = students.find(x => x.regNo === regNo);
  if (!s) return;
  if (!confirm(`Reset/Delete paid & total fee entry for ${s.name} (${regNo})?`)) return;
  s.paidFee = 0;
  s.totalFee = 0;
  saveLocal();
  renderAll();
}

const _origRenderAllFin = renderAll;
renderAll = function() { _origRenderAllFin(); renderExpenses(); renderDashboardFinance(); };

// v6 Branch Teachers + GPS Photo Attendance
let branchTeachers = JSON.parse(localStorage.getItem("mcec_v6_branch_teachers")) || [
  { id: "BT_DEFAULT_1", branchCode: "SUB01", name: "Branch Trainer 1", phone: "9876500001", subject: "Tally Prime & MS Office", username: "sub01_teacher", password: "123", active: true }
];
let gpsAttendanceLogs = JSON.parse(localStorage.getItem("mcec_v6_gps_attendance")) || [];
let currentGpsCoords = null;
let currentGpsPhotoDataUrl = "";
let gpsCameraStream = null;

function saveBranchTeachersLocal() { localStorage.setItem("mcec_v6_branch_teachers", JSON.stringify(branchTeachers)); }
function saveGpsAttendanceLocal() { localStorage.setItem("mcec_v6_gps_attendance", JSON.stringify(gpsAttendanceLogs)); }
function canManageBranchTeachers() { return !!currentUser && (currentUser.role === "admin" || currentUser.role === "subbranch"); }

function populateBranchTeacherSelects() {
  const branches = (typeof credentials !== "undefined" && credentials.branches) || [];
  const sel = document.getElementById("btBranchCode");
  const filterSel = document.getElementById("btFilterBranch");
  if (sel) {
    if (currentUser && currentUser.role === "subbranch") {
      const bCode = currentUser.branchCode || "SUB01";
      sel.innerHTML = `<option value="${escapeHtml(bCode)}">${escapeHtml(bCode)}</option>`;
    } else {
      sel.innerHTML = `<option value="Main">Main</option>` + branches.map(b => `<option value="${escapeHtml(b.code)}">${escapeHtml(b.code)} - ${escapeHtml(b.name || b.code)}</option>`).join("");
    }
  }
  if (filterSel) {
    if (currentUser && currentUser.role === "subbranch") {
      const bCode = currentUser.branchCode || "SUB01";
      filterSel.innerHTML = `<option value="${escapeHtml(bCode)}">${escapeHtml(bCode)}</option>`;
    } else {
      filterSel.innerHTML = `<option value="">All Branches</option><option value="Main">Main</option>` + branches.map(b => `<option value="${escapeHtml(b.code)}">${escapeHtml(b.code)}</option>`).join("");
    }
  }
}

async function saveBranchTeacher(e) {
  e.preventDefault();
  if (!canManageBranchTeachers()) return alert("Admin control required.");
  const editId = document.getElementById("btEditId").value;
  let branchCode = document.getElementById("btBranchCode").value.trim().toUpperCase();
  if (currentUser.role === "subbranch") branchCode = (currentUser.branchCode || "SUB01").toUpperCase();
  const entry = {
    id: editId || ("BT_" + Date.now()), branchCode,
    name: document.getElementById("btName").value.trim(),
    phone: document.getElementById("btPhone").value.trim(),
    subject: document.getElementById("btSubject").value.trim(),
    username: document.getElementById("btUsername").value.trim(),
    password: document.getElementById("btPassword").value.trim(),
    active: document.getElementById("btActive").value === "true"
  };
  if (editId) {
    const idx = branchTeachers.findIndex(t => t.id === editId);
    if (idx >= 0) branchTeachers[idx] = entry;
  } else branchTeachers.unshift(entry);
  saveBranchTeachersLocal();
  if (typeof supabaseClient !== "undefined" && supabaseClient) {
    try { await supabaseClient.from("branch_teachers").upsert({ id: entry.id, branch_code: entry.branchCode, name: entry.name, phone: entry.phone, subject: entry.subject, username: entry.username, password: entry.password, active: entry.active }); } catch (_) {}
  }
  cancelBranchTeacherEdit();
  renderBranchTeachers();
  alert("Branch teacher saved!");
}

function editBranchTeacher(id) {
  const t = branchTeachers.find(x => x.id === id);
  if (!t) return;
  document.getElementById("btEditId").value = t.id;
  document.getElementById("btBranchCode").value = t.branchCode;
  document.getElementById("btName").value = t.name;
  document.getElementById("btPhone").value = t.phone || "";
  document.getElementById("btSubject").value = t.subject || "";
  document.getElementById("btUsername").value = t.username;
  document.getElementById("btPassword").value = t.password;
  document.getElementById("btActive").value = String(t.active !== false);
  document.getElementById("btFormTitle").textContent = "Edit Branch Teacher";
  document.getElementById("btSubmitBtn").textContent = "Update Branch Teacher";
  document.getElementById("btCancelBtn").classList.remove("hidden");
}

function cancelBranchTeacherEdit() {
  ["btEditId","btName","btPhone","btSubject","btUsername","btPassword"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
  document.getElementById("btActive").value = "true";
  document.getElementById("btFormTitle").textContent = "Add / Edit Branch Teacher";
  document.getElementById("btSubmitBtn").textContent = "+ Add Branch Teacher";
  document.getElementById("btCancelBtn").classList.add("hidden");
}

function toggleBranchTeacherStatus(id) {
  const t = branchTeachers.find(x => x.id === id);
  if (!t) return;
  t.active = !(t.active !== false);
  saveBranchTeachersLocal();
  renderBranchTeachers();
}

function deleteBranchTeacher(id) {
  if (!confirm("Delete this branch teacher?")) return;
  branchTeachers = branchTeachers.filter(x => x.id !== id);
  saveBranchTeachersLocal();
  renderBranchTeachers();
}

function renderBranchTeachers() {
  const tbody = document.getElementById("branchTeachersBody");
  if (!tbody) return;
  populateBranchTeacherSelects();
  const isAdminCtrl = canManageBranchTeachers();
  const formCard = document.getElementById("branchTeacherFormCard");
  if (formCard) formCard.classList.toggle("hidden", !isAdminCtrl);
  const filterBranch = (document.getElementById("btFilterBranch") || {}).value || "";
  const q = ((document.getElementById("btSearch") || {}).value || "").toLowerCase();
  let rows = branchTeachers.slice();
  if (currentUser && currentUser.role === "subbranch") {
    const myBranch = (currentUser.branchCode || "SUB01").toUpperCase();
    rows = rows.filter(t => String(t.branchCode || "").toUpperCase() === myBranch);
  } else if (filterBranch) {
    rows = rows.filter(t => String(t.branchCode || "").toUpperCase() === filterBranch.toUpperCase());
  }
  if (q) rows = rows.filter(t => [t.name, t.username, t.branchCode, t.subject].some(v => String(v || "").toLowerCase().includes(q)));
  tbody.innerHTML = rows.length ? rows.map(t => {
    const active = t.active !== false;
    return `<tr>
      <td><b>${escapeHtml(t.branchCode)}</b></td><td><b>${escapeHtml(t.name)}</b></td><td>${escapeHtml(t.subject || "-")}</td>
      <td>${escapeHtml(t.phone || "-")}</td><td><code>${escapeHtml(t.username)}</code></td><td><code>${escapeHtml(t.password)}</code></td>
      <td><span class="pill ${active ? "pill-green" : "pill-red"}">${active ? "Active" : "Disabled"}</span></td>
      <td>${isAdminCtrl ? `<button class="btn-secondary btn-sm" onclick="editBranchTeacher('${escapeHtml(t.id)}')">Edit</button> <button class="btn-secondary btn-sm" onclick="toggleBranchTeacherStatus('${escapeHtml(t.id)}')">${active ? "Disable" : "Enable"}</button> <button class="btn-danger btn-sm" onclick="deleteBranchTeacher('${escapeHtml(t.id)}')">Del</button>` : `<span class="hint">Admin Only</span>`}</td>
    </tr>`;
  }).join("") : `<tr><td colspan="8" style="text-align:center;color:#64748b;">No branch teachers added yet.</td></tr>`;
}

function initGpsAttendanceUI() {
  const bInput = document.getElementById("gpsBranchCode");
  if (bInput && currentUser) {
    if (currentUser.role === "subbranch" || currentUser.role === "staff") {
      bInput.value = currentUser.branchCode || "SUB01";
      bInput.readOnly = currentUser.role === "subbranch";
    } else if (!bInput.value) { bInput.value = "Main"; bInput.readOnly = false; }
  }
  renderGpsAttendanceLogs();
}

function updateGpsStatusLabel() {
  const el = document.getElementById("gpsStatusText");
  if (!el) return;
  const g = currentGpsCoords ? `GPS: ${currentGpsCoords.lat.toFixed(5)}, ${currentGpsCoords.lng.toFixed(5)}` : "GPS: Not captured yet";
  const p = currentGpsPhotoDataUrl ? "Photo: Captured ✓" : "Photo: Not captured yet";
  el.textContent = `${g} • ${p}`;
}

function captureGpsLocation() {
  if (!navigator.geolocation) return alert("Geolocation not supported.");
  navigator.geolocation.getCurrentPosition(
    pos => {
      currentGpsCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
      const disp = document.getElementById("gpsCoordsDisplay");
      if (disp) disp.value = `${currentGpsCoords.lat.toFixed(6)}, ${currentGpsCoords.lng.toFixed(6)}`;
      updateGpsStatusLabel();
    },
    err => alert("GPS error: " + (err.message || "Allow location permission.")),
    { enableHighAccuracy: true, timeout: 12000 }
  );
}

async function openGpsCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return alert("Use file/camera upload button.");
  try {
    gpsCameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
    const box = document.getElementById("gpsCameraBox");
    const vid = document.getElementById("gpsVideoStream");
    if (vid) vid.srcObject = gpsCameraStream;
    if (box) box.classList.remove("hidden");
  } catch (err) { alert("Camera error: " + (err.message || "Permission denied.")); }
}

function snapGpsCameraPhoto() {
  const vid = document.getElementById("gpsVideoStream");
  const canvas = document.getElementById("gpsPhotoCanvas");
  if (!vid || !canvas) return;
  canvas.width = vid.videoWidth || 480;
  canvas.height = vid.videoHeight || 360;
  canvas.getContext("2d").drawImage(vid, 0, 0, canvas.width, canvas.height);
  currentGpsPhotoDataUrl = canvas.toDataURL("image/jpeg", 0.75);
  const prev = document.getElementById("gpsPhotoPreview");
  if (prev) { prev.src = currentGpsPhotoDataUrl; prev.classList.remove("hidden"); }
  updateGpsStatusLabel();
  closeGpsCamera();
}

function closeGpsCamera() {
  if (gpsCameraStream) { gpsCameraStream.getTracks().forEach(t => t.stop()); gpsCameraStream = null; }
  const box = document.getElementById("gpsCameraBox");
  if (box) box.classList.add("hidden");
}

async function onGpsPhotoFileChange(input) {
  const dataUrl = await fileToDataUrl(input);
  if (!dataUrl) return;
  currentGpsPhotoDataUrl = dataUrl;
  const prev = document.getElementById("gpsPhotoPreview");
  if (prev) { prev.src = currentGpsPhotoDataUrl; prev.classList.remove("hidden"); }
  updateGpsStatusLabel();
}

async function submitGpsPhotoAttendance() {
  if (!currentUser) return alert("Please login first.");
  if (!currentGpsCoords) return alert("Capture GPS location first.");
  if (!currentGpsPhotoDataUrl) return alert("Capture or upload a photo first.");
  const date = (document.getElementById("attDate") && document.getElementById("attDate").value) || new Date().toISOString().slice(0, 10);
  const branchCode = ((document.getElementById("gpsBranchCode") && document.getElementById("gpsBranchCode").value) || currentUser.branchCode || "SUB01").trim().toUpperCase();
  const addressNote = ((document.getElementById("gpsAddressNote") && document.getElementById("gpsAddressNote").value) || "").trim();
  const entry = {
    id: "GPS_" + Date.now(), attDate: date, timeStr: new Date().toLocaleTimeString("en-IN"),
    role: currentUser.role, userId: currentUser.teacherId || currentUser.role,
    userName: currentUser.name, branchCode, status: "Present",
    lat: currentGpsCoords.lat, lng: currentGpsCoords.lng,
    accuracyM: Math.round(currentGpsCoords.accuracy || 0), addressNote,
    photoDataUrl: currentGpsPhotoDataUrl
  };
  gpsAttendanceLogs.unshift(entry);
  saveGpsAttendanceLocal();
  if (typeof supabaseClient !== "undefined" && supabaseClient) {
    try { await supabaseClient.from("gps_attendance_logs").upsert({ id: entry.id, att_date: entry.attDate, time_str: entry.timeStr, role: entry.role, user_id: entry.userId, user_name: entry.userName, branch_code: entry.branchCode, status: entry.status, lat: entry.lat, lng: entry.lng, accuracy_m: entry.accuracyM, address_note: entry.addressNote, photo_data_url: entry.photoDataUrl }); } catch (_) {}
  }
  currentGpsPhotoDataUrl = "";
  const prev = document.getElementById("gpsPhotoPreview");
  if (prev) { prev.src = ""; prev.classList.add("hidden"); }
  updateGpsStatusLabel();
  renderGpsAttendanceLogs();
  alert("GPS + Photo Attendance recorded!");
}

function renderGpsAttendanceLogs() {
  const tbody = document.getElementById("gpsAttendanceLogsBody");
  if (!tbody) return;
  let rows = gpsAttendanceLogs.slice();
  if (currentUser && currentUser.role === "subbranch") {
    const bCode = (currentUser.branchCode || "SUB01").toUpperCase();
    rows = rows.filter(r => String(r.branchCode || "").toUpperCase() === bCode);
  } else if (currentUser && currentUser.role === "staff" && currentUser.teacherId) {
    rows = rows.filter(r => r.userId === currentUser.teacherId || r.userName === currentUser.name);
  }
  tbody.innerHTML = rows.length ? rows.map(r => `<tr>
    <td><img src="${r.photoDataUrl || AVATAR_SVG}" class="thumb" onclick="openGpsPhotoModal('${escapeHtml(r.id)}')" style="cursor:pointer;" /></td>
    <td>${escapeHtml(r.attDate)}<br><small>${escapeHtml(r.timeStr || "")}</small></td>
    <td><b>${escapeHtml(r.branchCode)}</b></td>
    <td>${escapeHtml(r.userName)}<br><small>${escapeHtml(String(r.role || "").toUpperCase())}</small></td>
    <td><a href="https://www.google.com/maps?q=${r.lat},${r.lng}" target="_blank" rel="noopener">${Number(r.lat).toFixed(5)}, ${Number(r.lng).toFixed(5)}</a>${r.addressNote ? `<br><small>${escapeHtml(r.addressNote)}</small>` : ""}</td>
    <td><span class="pill pill-green">${escapeHtml(r.status)}</span></td>
    <td><button class="btn-secondary btn-sm" onclick="openGpsPhotoModal('${escapeHtml(r.id)}')">View</button></td>
  </tr>`).join("") : `<tr><td colspan="7" style="text-align:center;color:#64748b;">No GPS + Photo attendance logs yet.</td></tr>`;
}

function openGpsPhotoModal(id) {
  const r = gpsAttendanceLogs.find(x => x.id === id);
  if (!r) return;
  document.getElementById("gpsPhotoModalTitle").textContent = `${r.userName} (${r.branchCode}) — ${r.attDate}`;
  document.getElementById("gpsPhotoModalBody").innerHTML = `
    <img src="${r.photoDataUrl || AVATAR_SVG}" style="max-width:100%;max-height:360px;border-radius:8px;border:2px solid #1b365d;" />
    <p style="margin-top:10px;font-size:13px;"><b>GPS:</b> ${Number(r.lat).toFixed(6)}, ${Number(r.lng).toFixed(6)} (±${r.accuracyM || 0}m)</p>
    <a class="btn-primary btn-sm" style="margin-top:8px;" href="https://www.google.com/maps?q=${r.lat},${r.lng}" target="_blank" rel="noopener">Open in Google Maps</a>
  `;
  document.getElementById("gpsPhotoModal").classList.remove("hidden");
}
function closeGpsPhotoModal() { const m = document.getElementById("gpsPhotoModal"); if (m) m.classList.add("hidden"); }

if (typeof renderAll === "function") {
  const _origRenderAllV6 = renderAll;
  renderAll = function() { _origRenderAllV6(); renderBranchTeachers(); initGpsAttendanceUI(); };
}
// ಪೇಜ್ ಓಪನ್ ಆದ ತಕ್ಷಣ Supabase ನಿಂದ ಶಾಶ್ವತ ಪಾಸ್‌ವರ್ಡ್ ತರುವುದು
(async function syncCredentialsFromSupabase() {
  try {
    const cfg = window.MCEC_CONFIG || {};
    if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return;
    const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    const { data, error } = await sb
      .from("app_settings")
      .select("*")
      .eq("id", "main")
      .single();

    if (!error && data) {
      if (data.admin_user) credentials.admin.username = data.admin_user;
      if (data.admin_pass) credentials.admin.password = data.admin_pass;
      if (data.staff_user) credentials.staff.username = data.staff_user;
      if (data.staff_pass) credentials.staff.password = data.staff_pass;
      saveLocal();

      // ಇನ್‌ಪುಟ್ ಬಾಕ್ಸ್‌ಗಳಿಗೂ ಹೊಸ ಯೂಸರ್‌ನೇಮ್ ಮತ್ತು ಪಾಸ್‌ವರ್ಡ್ ತುಂಬುವುದು
      const aUser = document.getElementById("credAdminUser");
      const aPass = document.getElementById("credAdminPass");
      const sUser = document.getElementById("credStaffUser");
      const sPass = document.getElementById("credStaffPass");
      if (aUser) aUser.value = credentials.admin.username;
      if (aPass) aPass.value = credentials.admin.password;
      if (sUser) sUser.value = credentials.staff.username;
      if (sPass) sPass.value = credentials.staff.password;
    }
  } catch (e) {
    console.error("Credential sync error:", e);
  }
})();
function getActiveSupabase() {
  if (supabaseClient) return supabaseClient;
  initSupabase();
  return supabaseClient;
}

// 1. Branch Logins -> Supabase (portal_settings: branch_logins_v1)
async function pushBranchesToSupabase() {
  const sb = getActiveSupabase();
  if (!sb) return;
  const list = credentials.branches || [];
  const { error } = await sb.from("portal_settings").upsert({
    key: "branch_logins_v1",
    value_json: list,
    updated_at: new Date().toISOString()
  });
  if (error) console.error("Branch sync error:", error.message);
}

const _origAddOrUpdateBranchLogin = addOrUpdateBranchLogin;
addOrUpdateBranchLogin = async function () {
  _origAddOrUpdateBranchLogin();
  await pushBranchesToSupabase();
};

const _origDeleteBranchLogin = deleteBranchLogin;
deleteBranchLogin = async function (code) {
  _origDeleteBranchLogin(code);
  await pushBranchesToSupabase();
};

// 2. Full Cloud Sync (Credentials + Branches + Students + Courses + Expenses + Remittances + Teachers + GPS)
async function pullAllFromSupabase() {
  const sb = getActiveSupabase();
  if (!sb) return;

  // Admin / Staff credentials
  const { data: appCfg } = await sb.from("app_settings").select("*").eq("id", "main").single();
  if (appCfg) {
    credentials.admin.username = appCfg.admin_user || credentials.admin.username;
    credentials.admin.password = appCfg.admin_pass || credentials.admin.password;
    credentials.staff.username = appCfg.staff_user || credentials.staff.username;
    credentials.staff.password = appCfg.staff_pass || credentials.staff.password;
    if (appCfg.student_default_pass) credentials.studentDefaultPassword = appCfg.student_default_pass;
  }

  // Portal settings (branches, courses, expenses, remittances, visibility, cms)
  const { data: settingsRows } = await sb
    .from("portal_settings")
    .select("key, value_json")
    .in("key", [
      "branch_logins_v1",
      "courses_v4",
      "expenses_v5",
      "fee_remittances_v5",
      "role_visibility_v4",
      "home_cms_v5",
      "attendance_v4"
    ]);

  (settingsRows || []).forEach(r => {
    if (!r.value_json) return;
    if (r.key === "branch_logins_v1" && Array.isArray(r.value_json)) {
      credentials.branches = r.value_json;
    } else if (r.key === "courses_v4" && Array.isArray(r.value_json)) {
      courses = r.value_json;
      saveCourses();
    } else if (r.key === "expenses_v5" && Array.isArray(r.value_json)) {
      expenses = r.value_json;
      saveExpensesLocal();
    } else if (r.key === "fee_remittances_v5" && Array.isArray(r.value_json)) {
      feeRemittances = r.value_json;
      saveRemittancesLocal();
    } else if (r.key === "role_visibility_v4") {
      visibility = mergeVisibility(r.value_json);
    } else if (r.key === "home_cms_v5") {
      homeCms = Object.assign({}, DEFAULT_HOME_CMS, r.value_json);
      renderHomeCms();
    } else if (r.key === "attendance_v4" && typeof r.value_json === "object") {
      attendance = r.value_json;
    }
  });

  // Students
  const { data: stRows } = await sb.from("students").select("data_json");
  if (stRows && stRows.length) {
    students = stRows.map(x => x.data_json).filter(Boolean);
  }

  // Branch teachers
  const { data: btRows } = await sb.from("branch_teachers").select("*");
  if (btRows && btRows.length) {
    branchTeachers = btRows.map(t => ({
      id: t.id,
      branchCode: t.branch_code,
      name: t.name,
      phone: t.phone || "",
      subject: t.subject || "",
      username: t.username,
      password: t.password,
      active: t.active !== false
    }));
    saveBranchTeachersLocal();
  }

  // GPS attendance
  const { data: gpsRows } = await sb.from("gps_attendance_logs").select("*");
  if (gpsRows && gpsRows.length) {
    gpsAttendanceLogs = gpsRows.map(g => ({
      id: g.id,
      attDate: g.att_date,
      timeStr: g.time_str,
      role: g.role,
      userId: g.user_id,
      userName: g.user_name,
      branchCode: g.branch_code,
      status: g.status,
      lat: g.lat,
      lng: g.lng,
      accuracyM: g.accuracy_m,
      addressNote: g.address_note,
      photoDataUrl: g.photo_data_url
    }));
    saveGpsAttendanceLocal();
  }

  saveLocal();
  if (currentUser) {
    loadCredentialsForm();
    renderAll();
  }
}

async function pushCoreSettingsToSupabase() {
  const sb = getActiveSupabase();
  if (!sb) return;
  await Promise.allSettled([
    sb.from("portal_settings").upsert({ key: "courses_v4", value_json: courses, updated_at: new Date().toISOString() }),
    sb.from("portal_settings").upsert({ key: "attendance_v4", value_json: attendance, updated_at: new Date().toISOString() }),
    sb.from("portal_settings").upsert({ key: "expenses_v5", value_json: expenses, updated_at: new Date().toISOString() }),
    sb.from("portal_settings").upsert({ key: "fee_remittances_v5", value_json: feeRemittances, updated_at: new Date().toISOString() })
  ]);
}

// Page load ಆದ ತಕ್ಷಣ Supabase ನಿಂದ ಎಲ್ಲಾ ಡೇಟಾ ಎಳೆಯುವುದು
pullAllFromSupabase(); 
// --- Branch Login & Credentials Sync with Supabase (portal_settings) ---
function getSbForSync() {
  if (typeof supabaseClient !== "undefined" && supabaseClient) return supabaseClient;
  const cfg = window.MCEC_CONFIG || {};
  const url = localStorage.getItem("mcec_sb_url") || cfg.SUPABASE_URL || "";
  const key = localStorage.getItem("mcec_sb_key") || cfg.SUPABASE_ANON_KEY || "";
  if (url && key && window.supabase) {
    supabaseClient = window.supabase.createClient(url, key);
    return supabaseClient;
  }
  return null;
}

async function saveBranchLoginsToPortal() {
  const sb = getSbForSync();
  if (!sb) return;
  const { error } = await sb.from("portal_settings").upsert({
    key: "branch_logins_v1",
    value_json: credentials.branches || [],
    updated_at: new Date().toISOString()
  });
  if (error) console.error("branch_logins_v1 save error:", error.message);
}

async function syncBranchLoginsFromPortal() {
  const sb = getSbForSync();
  if (!sb) return;
  const { data, error } = await sb
    .from("portal_settings")
    .select("key, value_json")
    .in("key", ["branch_logins_v1", "auth_credentials_v1"]);
  if (error || !data) return;

  data.forEach(row => {
    if (row.key === "branch_logins_v1" && Array.isArray(row.value_json)) {
      credentials.branches = row.value_json;
    }
    if (row.key === "auth_credentials_v1" && row.value_json && typeof row.value_json === "object") {
      if (row.value_json.studentDefaultPass) {
        credentials.studentDefaultPassword = row.value_json.studentDefaultPass;
      }
    }
  });

  saveLocal();
  if (typeof renderBranchCredentialsTable === "function") {
    renderBranchCredentialsTable();
  }
}

const _origAddBranch = addOrUpdateBranchLogin;
addOrUpdateBranchLogin = async function () {
  _origAddBranch();
  await saveBranchLoginsToPortal();
};

const _origDelBranch = deleteBranchLogin;
deleteBranchLogin = async function (code) {
  _origDelBranch(code);
  await saveBranchLoginsToPortal();
};

syncBranchLoginsFromPortal();
// ---------- Realtime Live Updates (Admin & Branch Logins) ----------
let mcecRealtimeChannel = null;
let mcecSyncTimer = null;

function scheduleRealtimeRefresh() {
  clearTimeout(mcecSyncTimer);
  mcecSyncTimer = setTimeout(async () => {
    if (typeof pullAllFromSupabase === "function") {
      await pullAllFromSupabase();
    } else {
      const sb = (typeof getSbForSync === "function") ? getSbForSync() : supabaseClient;
      if (!sb) return;
      const { data: stRows } = await sb.from("students").select("data_json");
      if (stRows && stRows.length) {
        students = stRows.map(x => x.data_json).filter(Boolean);
        saveLocal();
      }
      if (typeof syncBranchLoginsFromPortal === "function") {
        await syncBranchLoginsFromPortal();
      }
    }

    if (currentUser) {
      renderAll();
      if (typeof renderFeeRemittances === "function") renderFeeRemittances();
      if (typeof renderExpenses === "function") renderExpenses();
      if (typeof renderBranchTeachers === "function") renderBranchTeachers();
      if (typeof renderGpsAttendanceLogs === "function") renderGpsAttendanceLogs();
    }
  }, 250);
}

function startRealtimeLiveSync() {
  const sb = (typeof getActiveSupabase === "function")
    ? getActiveSupabase()
    : ((typeof getSbForSync === "function") ? getSbForSync() : supabaseClient);
  if (!sb || !sb.channel || mcecRealtimeChannel) return;

  mcecRealtimeChannel = sb
    .channel("mcec-erp-live-sync")
    .on("postgres_changes", { event: "*", schema: "public", table: "students" }, scheduleRealtimeRefresh)
    .on("postgres_changes", { event: "*", schema: "public", table: "portal_settings" }, scheduleRealtimeRefresh)
    .on("postgres_changes", { event: "*", schema: "public", table: "branch_teachers" }, scheduleRealtimeRefresh)
    .on("postgres_changes", { event: "*", schema: "public", table: "gps_attendance_logs" }, scheduleRealtimeRefresh)
    .on("postgres_changes", { event: "*", schema: "public", table: "app_settings" }, scheduleRealtimeRefresh)
    .on("postgres_changes", { event: "*", schema: "public", table: "site_settings" }, scheduleRealtimeRefresh)
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        console.log("Realtime ERP sync active");
      }
    });
}

startRealtimeLiveSync();

// Tab switch / Mobile resume ಆದಾಗಲೂ ತಾಜಾ data ತರಲು
const _origShowTabLive = showTab;
showTab = function (tabId, btn) {
  _origShowTabLive(tabId, btn);
  scheduleRealtimeRefresh();
};

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && currentUser) {
    scheduleRealtimeRefresh();
  }
});
const DELETED_REGS_KEY = "mcec_v4_deleted_student_regs";
let deletedStudentRegs = JSON.parse(localStorage.getItem(DELETED_REGS_KEY) || "[]");
let isDeletingStudent = false;

function markStudentDeletedLocally(regNo) {
  const key = String(regNo || "").trim().toUpperCase();
  if (!key) return;
  if (!deletedStudentRegs.includes(key)) {
    deletedStudentRegs.push(key);
    localStorage.setItem(DELETED_REGS_KEY, JSON.stringify(deletedStudentRegs));
  }
}

function filterOutDeletedStudents(list) {
  const blocked = new Set((deletedStudentRegs || []).map(x => String(x).toUpperCase()));
  return (list || []).filter(s => s && !blocked.has(String(s.regNo || "").trim().toUpperCase()));
}

deleteStudent = async function (regNo) {
  if (!currentUser || currentUser.role !== "admin") return alert("Only Admin can delete students.");
  if (!confirm("Delete student " + regNo + "?")) return;
  isDeletingStudent = true;
  const targetReg = String(regNo || "").trim();
  markStudentDeletedLocally(targetReg);

  students = students.filter(s => String(s.regNo).toLowerCase() !== targetReg.toLowerCase());
  // Immediately hide/remove deleted student's rows from Branch Fees Remittances (Admin Received Status & Bills)
  if (Array.isArray(feeRemittances)) {
    feeRemittances = feeRemittances.filter(r => String(r.regNo || "").trim().toLowerCase() !== targetReg.toLowerCase());
    if (typeof saveRemittancesLocal === "function") saveRemittancesLocal();
    if (typeof pushFeeRemittancesToSupabase === "function") {
      try { await pushFeeRemittancesToSupabase(); } catch (_) {}
    }
  }
  // Immediately clear deleted student's rows from Admin Direct Course Fee Receipts History
  if (typeof adminFeeReceipts !== "undefined" && Array.isArray(adminFeeReceipts)) {
    adminFeeReceipts = adminFeeReceipts.filter(r => String(r.regNo || "").trim().toLowerCase() !== targetReg.toLowerCase());
    if (typeof saveAdminFeeReceiptsLocal === "function") saveAdminFeeReceiptsLocal();
  }
  saveLocal();
  renderAll();

  const sb = (typeof getActiveSupabase === "function")
    ? getActiveSupabase()
    : ((typeof getSbForSync === "function") ? getSbForSync() : supabaseClient);

  if (sb) {
    let { error, count } = await sb
      .from("students")
      .delete({ count: "exact" })
      .eq("reg_no", targetReg);

    if (!error && (!count || count === 0)) {
      const res2 = await sb
        .from("students")
        .delete({ count: "exact" })
        .ilike("reg_no", targetReg);
      error = res2.error;
    }

    if (error) {
      console.error("Supabase delete error:", error.message);
      alert("Supabase delete failed: " + error.message);
    } else {
      const { data: checkRows } = await sb
        .from("students")
        .select("reg_no")
        .eq("reg_no", targetReg);
      if (!checkRows || checkRows.length === 0) {
        deletedStudentRegs = deletedStudentRegs.filter(x => x !== targetReg.toUpperCase());
        localStorage.setItem(DELETED_REGS_KEY, JSON.stringify(deletedStudentRegs));
      }
    }
  }

  setTimeout(() => { isDeletingStudent = false; }, 1200);
};

// =========================================================================
// ADDED UPDATES: Auto Unique Register No + Manual App No + Fast Live Fee Sync
// =========================================================================
function generateUniqueRegNo(branchCode = "MAIN") {
  const year = new Date().getFullYear();
  const cleanBranch = String(branchCode || "MAIN").trim().toUpperCase().replace(/[^A-Z0-9]/g, "") || "MAIN";
  const prefix = cleanBranch === "MAIN" ? `MC${year}` : `${cleanBranch}${year}`;

  const existingNums = (students || [])
    .map(s => String(s.regNo || "").toUpperCase())
    .filter(r => r.startsWith(prefix))
    .map(r => parseInt(r.slice(prefix.length), 10))
    .filter(n => !Number.isNaN(n));

  let nextSeq = (existingNums.length ? Math.max(...existingNums) : 0) + 1;
  let candidate = `${prefix}${String(nextSeq).padStart(4, "0")}`;

  const used = new Set((students || []).map(s => String(s.regNo || "").trim().toUpperCase()));
  while (used.has(candidate)) {
    nextSeq += 1;
    candidate = `${prefix}${String(nextSeq).padStart(4, "0")}`;
  }
  return candidate;
}

function refreshAdmissionRegNoField() {
  const regEl = document.getElementById("admReg");
  if (!regEl) return;
  const branchVal = (currentUser && currentUser.role === "subbranch")
    ? (currentUser.branchCode || "SUB01")
    : ((document.getElementById("admBranch") && document.getElementById("admBranch").value) || "MAIN");
  regEl.value = generateUniqueRegNo(branchVal);
}

// Override submitAdmission to enforce Manual Application No & Auto Unique Register No
submitAdmission = async function (e) {
  e.preventDefault();
  const photo = await fileToDataUrl(document.getElementById("admPhoto"));
  const docId = await fileToDataUrl(document.getElementById("admDocId"));
  const docEdu = await fileToDataUrl(document.getElementById("admDocEdu"));

  const branchCode = (currentUser && currentUser.role === "subbranch")
    ? (currentUser.branchCode || "SUB01").trim().toUpperCase()
    : ((document.getElementById("admBranch") && document.getElementById("admBranch").value.trim()) || "Main");

  const appNoEl = document.getElementById("admAppNo");
  const appNo = appNoEl ? appNoEl.value.trim() : "";
  if (!appNo) return alert("Please enter Application No (Manual).");

  const uniqueRegNo = generateUniqueRegNo(branchCode);
  const regEl = document.getElementById("admReg");
  if (regEl) regEl.value = uniqueRegNo;

  const newStudent = {
    applicationNo: appNo,
    regNo: uniqueRegNo,
    name: document.getElementById("admName").value.trim(),
    fatherName: document.getElementById("admFather").value.trim(),
    motherName: document.getElementById("admMother").value.trim(),
    dob: document.getElementById("admDob").value,
    gender: document.getElementById("admGender").value,
    phone: document.getElementById("admPhone").value.trim(),
    email: document.getElementById("admEmail").value.trim(),
    qualification: document.getElementById("admQual").value.trim(),
    aadhaar: document.getElementById("admAadhaar").value.trim(),
    branch: branchCode,
    address: document.getElementById("admAddress").value.trim(),
    course: document.getElementById("admCourse").value,
    batch: document.getElementById("admBatch").value.trim() || "Regular",
    admissionDate: document.getElementById("admDate").value,
    totalFee: Number(document.getElementById("admFee").value),
    paidFee: Number(document.getElementById("admPaid").value || 0),
    examStatus: "Not Appeared",
    courseStatus: "Pursuing",
    marksCardStatus: "Not Issued",
    issueDate: "",
    customPassword: "",
    marks: { sub1: 0, sub2: 0, sub3: 0, sub4: 0 },
    photo, docId, docEdu
  };

  students.push(newStudent);
  saveLocal();

  const sb = (typeof getActiveSupabase === "function")
    ? getActiveSupabase()
    : ((typeof getSbForSync === "function") ? getSbForSync() : supabaseClient);
  if (sb) {
    try {
      const { error } = await sb.from("students").upsert({
        reg_no: newStudent.regNo,
        name: newStudent.name,
        father_name: newStudent.fatherName,
        course: newStudent.course,
        phone: newStudent.phone,
        total_fee: newStudent.totalFee,
        paid_fee: newStudent.paidFee,
        exam_status: newStudent.examStatus,
        course_status: newStudent.courseStatus,
        marks_card_status: newStudent.marksCardStatus,
        data_json: newStudent
      });
      if (error) console.error("Student cloud sync error:", error.message);
    } catch (err) {
      console.error("Student cloud sync exception:", err);
    }
  }

  e.target.reset();
  if (currentUser && currentUser.role === "subbranch" && document.getElementById("admBranch")) {
    document.getElementById("admBranch").value = currentUser.branchCode || "";
  }
  refreshAdmissionRegNoField();
  renderAll();
  const idSel = document.getElementById("idStudentSelect");
  if (idSel) idSel.value = newStudent.regNo;
  renderIdCard();
  jumpTab("idcard");
  alert(`Admission completed!\nApplication No: ${appNo}\nAuto Register No: ${uniqueRegNo}`);
};

// Keep Auto Register No refreshed when opening admission tab or logging in
const _origShowTabPatch = showTab;
showTab = function (tabId, btn) {
  _origShowTabPatch(tabId, btn);
  if (tabId === "admission") {
    refreshAdmissionRegNoField();
  }
};

// Push fee remittances immediately to Supabase
async function pushFeeRemittancesToSupabase() {
  const sb = (typeof getActiveSupabase === "function")
    ? getActiveSupabase()
    : ((typeof getSbForSync === "function") ? getSbForSync() : supabaseClient);
  if (!sb) return;
  try {
    const { error } = await sb.from("portal_settings").upsert({
      key: "fee_remittances_v5",
      value_json: feeRemittances,
      updated_at: new Date().toISOString()
    });
    if (error) console.error("Fee remittance sync error:", error.message);
  } catch (err) {
    console.error("Fee remittance sync exception:", err);
  }
}

// Override submitBranchFeeRemittance for immediate Supabase sync
submitBranchFeeRemittance = async function (e) {
  e.preventDefault();
  if (!currentUser) return alert("Please login first.");
  const regNo = document.getElementById("remitStudentSelect").value;
  const st = students.find(x => x.regNo === regNo);
  const amount = Number(document.getElementById("remitAmount").value || 0);
  const billNo = document.getElementById("remitBillNo").value.trim();
  const date = document.getElementById("remitDate").value || new Date().toISOString().slice(0, 10);
  const remarks = document.getElementById("remitRemarks").value.trim();
  const fileInput = document.getElementById("remitBillFile");
  const file = fileInput.files && fileInput.files[0];

  if (!st || amount <= 0 || !billNo || !file) return alert("Please select student, amount, bill no, and upload bill file.");

  const billDataUrl = await fileToDataUrl(fileInput);
  const branchName = currentUser.role === "subbranch" ? currentUser.name : (st.branch || "Branch");

  const entry = {
    id: "REM_" + Date.now(), date, branch: branchName,
    branchCode: currentUser.role === "subbranch" ? currentUser.branchCode : (st.branch || "SUB01"),
    regNo: st.regNo, studentName: st.name, course: st.course, billNo, amount, remarks,
    billFileName: file.name, billFileType: file.type || "application/octet-stream",
    billDataUrl, status: "Sent to Admin", sentAt: new Date().toISOString(), receivedAt: ""
  };

  feeRemittances.unshift(entry);
  saveRemittancesLocal();
  await pushFeeRemittancesToSupabase();

  e.target.reset();
  populateRemitStudentSelect();
  renderFeeRemittances();
  alert(`Bill ${billNo} (₹${amount}) sent live to Admin Login!`);
};

// Override markRemittanceReceived for immediate Supabase sync of both remittances & student paidFee
markRemittanceReceived = async function (id) {
  const item = feeRemittances.find(r => r.id === id);
  if (!item) return;
  item.status = "Admin Received";
  item.receivedAt = new Date().toLocaleString("en-IN");

  const sb = (typeof getActiveSupabase === "function")
    ? getActiveSupabase()
    : ((typeof getSbForSync === "function") ? getSbForSync() : supabaseClient);

  if (!item.feeCredited) {
    const st = students.find(s => String(s.regNo).toUpperCase() === String(item.regNo).toUpperCase());
    if (st) {
      st.paidFee = Number(st.paidFee || 0) + Number(item.amount || 0);
      item.feeCredited = true;
      saveLocal();
      if (sb) {
        try {
          await sb.from("students").upsert({
            reg_no: st.regNo, name: st.name, father_name: st.fatherName,
            course: st.course, phone: st.phone, total_fee: st.totalFee,
            paid_fee: st.paidFee, exam_status: st.examStatus,
            course_status: st.courseStatus, marks_card_status: st.marksCardStatus,
            data_json: st
          });
        } catch (_) {}
      }
    }
  }

  saveRemittancesLocal();
  await pushFeeRemittancesToSupabase();
  renderAll();
  alert(`Marked Bill ${item.billNo} as Admin Received!`);
};

// Fast Live Sync Polling Fallback (every 3s while ERP is open)
setInterval(() => {
  if (currentUser && typeof scheduleRealtimeRefresh === "function") {
    scheduleRealtimeRefresh();
  }
}, 3000);

// =========================================================================
// FAST LIVE ENTRY + IMMEDIATE GREEN BOX SUCCESS NOTIFICATION
// =========================================================================
function ensureToastContainer() {
  let c = document.getElementById("mcecToastContainer");
  if (!c) {
    c = document.createElement("div");
    c.id = "mcecToastContainer";
    document.body.appendChild(c);
  }
  return c;
}

function showGreenSuccessBox(message, durationMs = 3500) {
  showToast(message, "success", durationMs);
}

function showToast(message, type = "success", durationMs = 3500) {
  const container = ensureToastContainer();
  const box = document.createElement("div");
  const icon = type === "error" ? "✖" : (type === "info" ? "ℹ" : "✔");
  box.className = `mcec-toast mcec-toast-${type}`;
  box.setAttribute("role", "status");
  box.innerHTML = `<span>${icon} ${escapeHtml(String(message || ""))}</span><span class="mcec-toast-close">&times;</span>`;
  box.onclick = () => box.remove();
  container.appendChild(box);
  setTimeout(() => {
    box.style.transition = "opacity 0.25s ease";
    box.style.opacity = "0";
    setTimeout(() => box.remove(), 260);
  }, durationMs);
}

// Automatically convert all alert() messages to non-blocking Green Box / Toast
const _nativeAlert = window.alert ? window.alert.bind(window) : console.log;
window.alert = function (msg) {
  const text = String(msg || "");
  const isError = /error|fail|invalid|please |only admin|not found|denied|ಸೇವ್ ಆಗಲಿಲ್ಲ|ಲೋಡ್ ಆಗಿಲ್ಲ/i.test(text);
  showToast(text, isError ? "error" : "success", isError ? 4500 : 3500);
};

// Fast Live Fees Entry (Instant UI update + immediate Supabase sync + Green Box)
const _origPayFeeFast = payFee;
payFee = function (regNo) {
  const s = students.find(x => String(x.regNo).toLowerCase() === String(regNo).toLowerCase());
  if (!s) return showToast("Student not found!", "error");
  const bal = Math.max(0, Number(s.totalFee || 0) - Number(s.paidFee || 0));
  const raw = prompt(`Enter payment amount (₹) for ${s.name} (Balance: ₹${bal}):`);
  if (raw === null) return;
  const amt = Number(raw);
  if (!amt || isNaN(amt) || amt <= 0) return showToast("Please enter a valid payment amount.", "error");

  s.paidFee = Number(s.paidFee || 0) + amt;
  saveLocal();
  renderAll();
  showGreenSuccessBox(`Fees ₹${amt.toLocaleString("en-IN")} saved successfully for ${s.name} (${s.regNo})!`);

  const sb = (typeof getActiveSupabase === "function") ? getActiveSupabase() : supabaseClient;
  if (sb) {
    sb.from("students").upsert({
      reg_no: s.regNo, name: s.name, father_name: s.fatherName,
      course: s.course, phone: s.phone, total_fee: s.totalFee,
      paid_fee: s.paidFee, exam_status: s.examStatus,
      course_status: s.courseStatus, marks_card_status: s.marksCardStatus,
      data_json: s
    }).then(({ error }) => {
      if (error) console.error("Fast fee sync error:", error.message);
    });
  }
};

// Fast Live Attendance Save (Instant UI + background Supabase sync)
const _origSaveAttendanceFast = saveAttendance;
saveAttendance = function () {
  _origSaveAttendanceFast();
  if (typeof pushCoreSettingsToSupabase === "function") {
    pushCoreSettingsToSupabase();
  }
};

// Fast Live Courses & Fees Sync
const _origSaveCoursesFast = saveCourses;
saveCourses = function () {
  _origSaveCoursesFast();
  const sb = (typeof getActiveSupabase === "function") ? getActiveSupabase() : supabaseClient;
  if (sb) {
    sb.from("portal_settings").upsert({
      key: "courses_v4", value_json: courses, updated_at: new Date().toISOString()
    }).then(() => {});
  }
};

// Fast Live Expenses Sync
const _origSaveExpensesFast = saveExpensesLocal;
saveExpensesLocal = function () {
  _origSaveExpensesFast();
  const sb = (typeof getActiveSupabase === "function") ? getActiveSupabase() : supabaseClient;
  if (sb) {
    sb.from("portal_settings").upsert({
      key: "expenses_v5", value_json: expenses, updated_at: new Date().toISOString()
    }).then(() => {});
  }
};

// =========================================================================
// ADMIN DIRECT COURSE FEES RECEIVE (Inside Admin Login -> Fees Status)
// =========================================================================
let adminFeeReceipts = JSON.parse(localStorage.getItem("mcec_v5_admin_fee_receipts")) || [];

function saveAdminFeeReceiptsLocal() {
  localStorage.setItem("mcec_v5_admin_fee_receipts", JSON.stringify(adminFeeReceipts));
  const sb = (typeof getActiveSupabase === "function") ? getActiveSupabase() : supabaseClient;
  if (sb) {
    sb.from("portal_settings").upsert({
      key: "admin_fee_receipts_v5",
      value_json: adminFeeReceipts,
      updated_at: new Date().toISOString()
    }).then(() => {});
  }
}

function populateAdminFeeStudentSelect() {
  const sel = document.getElementById("adminFeeStudentSelect");
  if (!sel) return;
  const prevVal = sel.value;
  sel.innerHTML = (students || []).map(s => {
    const bal = Math.max(0, Number(s.totalFee || 0) - Number(s.paidFee || 0));
    return `<option value="${escapeHtml(s.regNo)}">${escapeHtml(s.regNo)} - ${escapeHtml(s.name)} (${escapeHtml(s.course)}) [Bal: ₹${bal.toLocaleString("en-IN")}]</option>`;
  }).join("");
  if (prevVal && (students || []).some(s => s.regNo === prevVal)) {
    sel.value = prevVal;
  }
  const dt = document.getElementById("adminFeeDate");
  if (dt && !dt.value) dt.value = new Date().toISOString().slice(0, 10);
  onAdminFeeStudentChange();
}

function onAdminFeeStudentChange() {
  const sel = document.getElementById("adminFeeStudentSelect");
  const reg = sel ? sel.value : "";
  const s = (students || []).find(x => String(x.regNo).toLowerCase() === String(reg).toLowerCase());
  const totalEl = document.getElementById("adminFeeTotalDisplay");
  const paidEl = document.getElementById("adminFeePaidDisplay");
  const balEl = document.getElementById("adminFeeBalanceDisplay");
  const amtEl = document.getElementById("adminFeeAmount");
  if (!s) {
    if (totalEl) totalEl.value = "₹0";
    if (paidEl) paidEl.value = "₹0";
    if (balEl) balEl.value = "₹0";
    return;
  }
  const total = Number(s.totalFee || 0);
  const paid = Number(s.paidFee || 0);
  const bal = Math.max(0, total - paid);
  if (totalEl) totalEl.value = "₹" + total.toLocaleString("en-IN");
  if (paidEl) paidEl.value = "₹" + paid.toLocaleString("en-IN");
  if (balEl) balEl.value = "₹" + bal.toLocaleString("en-IN");
  if (amtEl && (!amtEl.value || Number(amtEl.value) <= 0)) {
    amtEl.value = bal > 0 ? bal : "";
  }
}

async function submitAdminDirectFeeReceive(e) {
  e.preventDefault();
  if (!currentUser || currentUser.role !== "admin") {
    return alert("Only Admin can receive direct course fees.");
  }
  const regNo = document.getElementById("adminFeeStudentSelect").value;
  const st = (students || []).find(x => String(x.regNo).toLowerCase() === String(regNo).toLowerCase());
  if (!st) return alert("Please select a valid student.");

  const amount = Number(document.getElementById("adminFeeAmount").value || 0);
  if (!amount || isNaN(amount) || amount <= 0) {
    return alert("Please enter a valid fee amount.");
  }
  const date = document.getElementById("adminFeeDate").value || new Date().toISOString().slice(0, 10);
  const mode = document.getElementById("adminFeeMode").value || "Cash";
  const receiptNo = (document.getElementById("adminFeeReceiptNo").value || "").trim() || ("RCPT-" + Date.now().toString().slice(-6));
  const remarks = (document.getElementById("adminFeeRemarks").value || "").trim();

  st.paidFee = Number(st.paidFee || 0) + amount;
  saveLocal();

  const receipt = {
    id: "ARCP_" + Date.now(),
    date,
    receiptNo,
    regNo: st.regNo,
    studentName: st.name,
    course: st.course,
    mode,
    amount,
    remarks,
    receivedAt: new Date().toISOString()
  };
  adminFeeReceipts.unshift(receipt);
  saveAdminFeeReceiptsLocal();

  const sb = (typeof getActiveSupabase === "function") ? getActiveSupabase() : supabaseClient;
  if (sb) {
    try {
      await sb.from("students").upsert({
        reg_no: st.regNo,
        name: st.name,
        father_name: st.fatherName,
        course: st.course,
        phone: st.phone,
        total_fee: st.totalFee,
        paid_fee: st.paidFee,
        exam_status: st.examStatus,
        course_status: st.courseStatus,
        marks_card_status: st.marksCardStatus,
        data_json: st
      });
    } catch (err) {
      console.error("Supabase direct fee sync error:", err);
    }
  }

  document.getElementById("adminFeeAmount").value = "";
  document.getElementById("adminFeeReceiptNo").value = "";
  document.getElementById("adminFeeRemarks").value = "";
  renderAll();
  if (typeof showGreenSuccessBox === "function") {
    showGreenSuccessBox(`Course Fees ₹${amount.toLocaleString("en-IN")} received from ${st.name} (${st.regNo})! Receipt: ${receiptNo}`);
  } else {
    alert(`Course Fees ₹${amount.toLocaleString("en-IN")} received from ${st.name} (${st.regNo})!`);
  }
}

function renderAdminDirectFeeSection() {
  const isAdmin = currentUser && currentUser.role === "admin";
  const card = document.getElementById("adminDirectFeeReceiveCard");
  const histCard = document.getElementById("adminDirectFeeHistoryCard");
  if (card) card.classList.toggle("hidden", !isAdmin);
  if (histCard) histCard.classList.toggle("hidden", !isAdmin);
  if (!isAdmin) return;

  populateAdminFeeStudentSelect();

  const tbody = document.getElementById("adminFeeReceiptsBody");
  if (tbody) {
    const activeRegSet = new Set((students || []).map(s => String(s.regNo || "").trim().toLowerCase()));
    const visibleReceipts = (adminFeeReceipts || []).filter(r => {
      const rReg = String(r.regNo || "").trim().toLowerCase();
      return !rReg || activeRegSet.has(rReg);
    });
    tbody.innerHTML = visibleReceipts.length ? visibleReceipts.map(r => `
      <tr>
        <td>${escapeHtml(r.date)}</td>
        <td><b>${escapeHtml(r.receiptNo)}</b></td>
        <td>${escapeHtml(r.studentName)}<br><small>${escapeHtml(r.regNo)}</small></td>
        <td>${escapeHtml(r.course || "-")}</td>
        <td>${escapeHtml(r.mode || "Cash")}</td>
        <td><b>₹${Number(r.amount || 0).toLocaleString("en-IN")}</b></td>
        <td>${escapeHtml(r.remarks || "-")}</td>
      </tr>
    `).join("") : `<tr><td colspan="7" style="text-align:center;color:#64748b;">No direct fee receipts recorded yet.</td></tr>`;
  }
}

const _origRenderFeesWithAdminDirect = renderFees;
renderFees = function () {
  _origRenderFeesWithAdminDirect();
  renderAdminDirectFeeSection();
};

// Sync admin_fee_receipts_v5 from Supabase on startup if available
(async function syncAdminFeeReceiptsFromSupabase() {
  try {
    const sb = (typeof getActiveSupabase === "function") ? getActiveSupabase() : supabaseClient;
    if (!sb) return;
    const { data, error } = await sb
      .from("portal_settings")
      .select("value_json")
      .eq("key", "admin_fee_receipts_v5")
      .single();
    if (!error && data && Array.isArray(data.value_json)) {
      adminFeeReceipts = data.value_json;
      localStorage.setItem("mcec_v5_admin_fee_receipts", JSON.stringify(adminFeeReceipts));
      if (currentUser && currentUser.role === "admin") {
        renderAdminDirectFeeSection();
      }
    }
  } catch (_) {}
})();

// ---------- Manual Delete for Branch Fees Remittances (Admin) ----------
async function deleteRemittance(id) {
  if (!currentUser || currentUser.role !== "admin") return alert("Only Admin can delete fee remittances.");
  const item = (feeRemittances || []).find(r => r.id === id);
  if (!item) return;
  if (!confirm(`Delete remittance bill ${item.billNo || id} (${item.studentName || item.regNo})?`)) return;
  feeRemittances = (feeRemittances || []).filter(r => r.id !== id);
  saveRemittancesLocal();
  if (typeof pushFeeRemittancesToSupabase === "function") {
    try { await pushFeeRemittancesToSupabase(); } catch (_) {}
  }
  renderFeeRemittances();
  if (typeof showGreenSuccessBox === "function") {
    showGreenSuccessBox(`Deleted remittance bill ${item.billNo || id}.`);
  }
}


// ---------- Modern Grouped Sub-Tabs & Breadcrumb Helpers ----------
function toggleNavGroup(btn) {
  const grp = btn && btn.closest(".nav-group");
  if (grp) grp.classList.toggle("open");
}

function filterSidebarTabs(query) {
  const q = String(query || "").trim().toLowerCase();
  document.querySelectorAll(".nav-group").forEach(grp => {
    let anyVisible = false;
    grp.querySelectorAll(".side-btn").forEach(btn => {
      if (btn.classList.contains("hidden") && !btn.dataset.searchHidden) return;
      const match = !q || btn.textContent.toLowerCase().includes(q);
      btn.style.display = match ? "" : "none";
      if (match) anyVisible = true;
    });
    grp.style.display = anyVisible ? "" : "none";
    if (q && anyVisible) grp.classList.add("open");
  });
}

function updateErpBreadcrumb(tabId) {
  const btn = document.querySelector(`.side-btn[data-tab="${tabId}"]`);
  const grp = btn ? btn.closest(".nav-group") : null;
  const grpTitle = grp ? (grp.querySelector(".nav-group-header span")?.textContent || "ERP") : "ERP";
  const tabTitle = btn ? btn.textContent.trim() : (TAB_LABELS[tabId] || tabId);
  const gEl = document.getElementById("erpBreadcrumbGroup");
  const tEl = document.getElementById("erpBreadcrumbTab");
  if (gEl) gEl.textContent = grpTitle;
  if (tEl) tEl.textContent = tabTitle;
  if (grp) grp.classList.add("open");
}

const _origApplyRoleSidebarVisibilityGrouped = applyRoleSidebarVisibility;
applyRoleSidebarVisibility = function () {
  _origApplyRoleSidebarVisibilityGrouped();
  document.querySelectorAll(".nav-group").forEach(grp => {
    const visibleBtns = Array.from(grp.querySelectorAll(".side-btn")).filter(b => !b.classList.contains("hidden"));
    grp.classList.toggle("hidden", visibleBtns.length === 0);
  });
};

const _origShowTabBreadcrumb = showTab;
showTab = function (tabId, btn) {
  _origShowTabBreadcrumb(tabId, btn);
  const activePane = Array.from(document.querySelectorAll(".tab-pane")).find(p => !p.classList.contains("hidden"));
  const actualTab = activePane ? activePane.id.replace(/^tab-/, "") : tabId;
  updateErpBreadcrumb(actualTab);
};


// =========================================================================
// BULK ADMITTED STUDENTS UPLOAD (Admin -> Students & Academics)
// =========================================================================
let bulkParsedRows = [];

function populateBulkCourseDropdown() {
  const sel = document.getElementById("bulkDefaultCourse");
  if (!sel) return;
  const list = (typeof courses !== "undefined" && Array.isArray(courses) && courses.length)
    ? courses
    : [{ name: "Tally Prime with GST", fee: 5000 }];
  sel.innerHTML = list.map(c => `<option value="${escapeHtml(c.name)}" data-fee="${Number(c.fee || 0)}">${escapeHtml(c.name)}</option>`).join("");
}

function downloadBulkStudentTemplate() {
  const headers = [
    "appNo,name,fatherName,motherName,dob,gender,phone,email,qualification,branch,course,batch,totalFee,paidFee,address",
    "APP101,Anitha Rao,Raghavendra,Suma,2004-03-15,Female,9845001122,anitha@example.com,B.Com,Main,Tally Prime with GST,Morning,5000,2500,Mariyammanahalli",
    "APP102,Vikram Gowda,Prakash,Kavitha,2002-08-21,Male,9845003344,vikram@example.com,PUC,SUB01,DCA,Evening,8000,4000,Thambrahalli"
  ].join("\n");
  const blob = new Blob([headers], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "bulk_students_template.csv";
  a.click();
  URL.revokeObjectURL(url);
  if (typeof showGreenSuccessBox === "function") showGreenSuccessBox("Downloaded bulk_students_template.csv");
}

function exportStudentsCsv() {
  const cols = ["regNo","applicationNo","name","fatherName","motherName","dob","gender","phone","email","qualification","branch","course","batch","totalFee","paidFee","courseStatus","examStatus","marksCardStatus","address"];
  const esc = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [cols.join(",")];
  (students || []).forEach(s => lines.push(cols.map(c => esc(s[c])).join(",")));
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `students_export_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  if (typeof showGreenSuccessBox === "function") showGreenSuccessBox(`Exported ${(students || []).length} students to CSV.`);
}

function parseCsvLine(line, delimiter = ",") {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function handleBulkStudentFileChange(input) {
  const file = input && input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const ta = document.getElementById("bulkStudentCsvText");
    if (ta) ta.value = String(reader.result || "");
    previewBulkStudents();
  };
  reader.readAsText(file);
}

function previewBulkStudents() {
  populateBulkCourseDropdown();
  const raw = (document.getElementById("bulkStudentCsvText")?.value || "").trim();
  const tbody = document.getElementById("bulkPreviewTableBody");
  const summary = document.getElementById("bulkImportSummary");
  bulkParsedRows = [];
  if (!raw) {
    if (tbody) tbody.innerHTML = `<tr><td colspan="11" style="text-align:center;color:#64748b;">No CSV rows found.</td></tr>`;
    if (summary) summary.textContent = "";
    return;
  }
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const firstCols = parseCsvLine(lines[0], delimiter).map(c => c.toLowerCase());
  const hasHeader = firstCols.includes("name") || firstCols.includes("phone") || firstCols.includes("appno");
  const dataLines = hasHeader ? lines.slice(1) : lines;

  const defBranch = (document.getElementById("bulkDefaultBranch")?.value || "Main").trim() || "Main";
  const defCourse = (document.getElementById("bulkDefaultCourse")?.value || "Tally Prime with GST").trim();
  const defBatch = (document.getElementById("bulkDefaultBatch")?.value || "Regular").trim() || "Regular";
  const courseObj = (typeof courses !== "undefined" ? courses : []).find(c => c.name === defCourse);
  const defFee = Number(courseObj?.fee || 0);

  const runningStudents = [...(students || [])];
  dataLines.forEach((line, idx) => {
    const cols = parseCsvLine(line, delimiter);
    const appNo = cols[0] || `BULK-${idx + 1}`;
    const name = cols[1] || "";
    const fatherName = cols[2] || "";
    const motherName = cols[3] || "";
    const dob = cols[4] || "";
    const gender = cols[5] || "Male";
    const phone = cols[6] || "";
    const email = cols[7] || "";
    const qualification = cols[8] || "";
    const branch = (cols[9] || defBranch).trim().toUpperCase() || "MAIN";
    const courseName = cols[10] || defCourse;
    const batch = cols[11] || defBatch;
    const totalFee = cols[12] !== undefined && cols[12] !== "" ? Number(cols[12]) || 0 : defFee;
    const paidFee = cols[13] !== undefined && cols[13] !== "" ? Number(cols[13]) || 0 : 0;
    const address = cols[14] || "";
    if (!name || !phone) return;

    const year = new Date().getFullYear();
    const cleanBranch = branch.replace(/[^A-Z0-9]/g, "") || "MAIN";
    const prefix = cleanBranch === "MAIN" ? `MC${year}` : `${cleanBranch}${year}`;
    const used = new Set(runningStudents.map(s => String(s.regNo || "").toUpperCase()));
    let seq = 1;
    let regNo = `${prefix}${String(seq).padStart(4, "0")}`;
    while (used.has(regNo)) { seq++; regNo = `${prefix}${String(seq).padStart(4, "0")}`; }

    const record = {
      applicationNo: appNo, regNo, name, fatherName, motherName, dob, gender, phone, email, qualification,
      aadhaar: "", branch, address, course: courseName, batch,
      admissionDate: new Date().toISOString().slice(0, 10),
      totalFee, paidFee, examStatus: "Not Appeared", courseStatus: "Pursuing", marksCardStatus: "Not Issued",
      issueDate: "", customPassword: "", marks: { sub1: 0, sub2: 0, sub3: 0, sub4: 0 },
      photo: "", docId: "", docEdu: ""
    };
    runningStudents.push(record);
    bulkParsedRows.push(record);
  });

  if (tbody) {
    tbody.innerHTML = bulkParsedRows.length ? bulkParsedRows.map((r, i) => `
      <tr>
        <td>${i + 1}</td><td>${escapeHtml(r.applicationNo)}</td><td><b>${escapeHtml(r.regNo)}</b></td>
        <td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.fatherName || "-")}</td><td>${escapeHtml(r.phone)}</td>
        <td>${escapeHtml(r.branch)}</td><td>${escapeHtml(r.course)}</td>
        <td>₹${Number(r.totalFee || 0).toLocaleString("en-IN")}</td><td>₹${Number(r.paidFee || 0).toLocaleString("en-IN")}</td>
        <td><span class="pill pill-green">Ready</span></td>
      </tr>
    `).join("") : `<tr><td colspan="11" style="text-align:center;color:#dc2626;">No valid rows found (Name and Phone are required).</td></tr>`;
  }
  if (summary) summary.textContent = `${bulkParsedRows.length} valid student row(s) ready to import.`;
}

async function importBulkStudents() {
  if (!currentUser || currentUser.role !== "admin") return alert("Only Admin can bulk upload students.");
  if (!bulkParsedRows.length) previewBulkStudents();
  if (!bulkParsedRows.length) return alert("Please provide at least one valid student row (Name & Phone).");

  const imported = [];
  for (const row of bulkParsedRows) {
    const cleanRow = Object.assign({}, row);
    cleanRow.regNo = (typeof generateUniqueRegNo === "function") ? generateUniqueRegNo(cleanRow.branch || "MAIN") : cleanRow.regNo;
    students.push(cleanRow);
    imported.push(cleanRow);
  }
  saveLocal();

  const sb = (typeof getActiveSupabase === "function") ? getActiveSupabase() : supabaseClient;
  if (sb && imported.length) {
    try {
      const payload = imported.map(s => ({
        reg_no: s.regNo, name: s.name, father_name: s.fatherName, course: s.course, phone: s.phone,
        total_fee: s.totalFee, paid_fee: s.paidFee, exam_status: s.examStatus,
        course_status: s.courseStatus, marks_card_status: s.marksCardStatus, data_json: s
      }));
      const { error } = await sb.from("students").upsert(payload);
      if (error) console.error("Bulk Supabase upsert error:", error.message);
    } catch (err) { console.error("Bulk Supabase exception:", err); }
  }

  bulkParsedRows = [];
  const ta = document.getElementById("bulkStudentCsvText");
  const fi = document.getElementById("bulkStudentFile");
  if (ta) ta.value = "";
  if (fi) fi.value = "";
  const tbody = document.getElementById("bulkPreviewTableBody");
  if (tbody) tbody.innerHTML = `<tr><td colspan="11" style="text-align:center;color:#065f46;">Imported ${imported.length} students successfully!</td></tr>`;
  const summary = document.getElementById("bulkImportSummary");
  if (summary) summary.textContent = `Imported ${imported.length} students.`;

  renderAll();
  if (typeof showGreenSuccessBox === "function") showGreenSuccessBox(`Bulk import completed! ${imported.length} admitted students added & synced.`);
}

const _origShowTabBulk = showTab;
showTab = function (tabId, btn) {
  _origShowTabBulk(tabId, btn);
  if (tabId === "bulkStudents") populateBulkCourseDropdown();
};
