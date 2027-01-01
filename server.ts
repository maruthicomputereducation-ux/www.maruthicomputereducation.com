import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  ALL_TABS,
  computeStudentTotals,
  createDefaultVisibility,
  getPermissionsForRole,
  hashPassword,
  isValidMediaUrl,
  loadDb,
  sanitizeStudentForOutput,
  saveDb,
  toYouTubeEmbedUrl,
  verifyPassword,
} from './server/store.ts';
import type {
  AuthUser,
  ExamQuestion,
  HomeCmsVideo,
  StudentRecord,
  SubjectMark,
  TabKey,
  UserRole,
} from './src/types.ts';

interface SessionEntry {
  token: string;
  user: Omit<AuthUser, 'permissions'>;
  expiresAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const sessions = new Map<string, SessionEntry>();

function pruneSessions(): void {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) {
      sessions.delete(key);
    }
  }
}

function createSession(user: Omit<AuthUser, 'permissions'>): string {
  pruneSessions();
  const token = crypto.randomBytes(32).toString('base64url');
  sessions.set(token, {
    token,
    user,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

function getEnvAdminCredentials(): { username: string; password: string } | null {
  const pass = (process.env.ADMIN_PASSCODE || '').trim();
  if (!pass) return null;
  const user = (process.env.ADMIN_USERNAME || 'admin').trim();
  return { username: user, password: pass };
}

function isAdminConfigured(): boolean {
  if (getEnvAdminCredentials()) return true;
  const db = loadDb();
  return Boolean(db.credentials.adminHash);
}

interface AuthedRequest extends Request {
  authUser?: AuthUser;
  authToken?: string;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const entry = sessions.get(token);
  if (!entry || entry.expiresAt <= Date.now()) {
    if (entry) sessions.delete(token);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  entry.expiresAt = Date.now() + SESSION_TTL_MS;
  const db = loadDb();
  req.authToken = token;
  req.authUser = {
    ...entry.user,
    permissions: getPermissionsForRole(entry.user.role, db.visibility),
  };
  next();
}

function requireTab(tab: TabKey) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (user.role === 'admin' || user.permissions[tab]) {
      next();
      return;
    }
    res.status(403).json({ error: `Access denied for ${tab}` });
  };
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Admin privileges required' });
    return;
  }
  next();
}

function getExamLockKey(regNo: string, dateStr: string): string {
  return `${String(regNo || '').trim().toUpperCase()}__${String(dateStr || '').trim()}`;
}

function csvCell(value: unknown): string {
  const s = String(value ?? '');
  const escaped = s.replace(/"/g, '""');
  return `"${escaped}"`;
}

function cleanString(value: unknown, maxLen = 500): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function cleanNumber(value: unknown, min = 0, max = 10000000): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function cleanMedia(value: unknown, maxLen = 4_000_000): string {
  const str = String(value ?? '').trim();
  if (!str) return '';
  if (str.length > maxLen) return '';
  return isValidMediaUrl(str) ? str : '';
}

function safeCompareText(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function startServer(): Promise<void> {
  const app = express();
  const isProduction = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT || 3000);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ---------- Public API ----------
  app.get('/api/public/bootstrap', (_req, res) => {
    const db = loadDb();
    res.json({
      homeCms: db.homeCms,
      courses: db.courses,
      examMeta: {
        title: db.examConfig.title,
        date: db.examConfig.date,
        durationMin: db.examConfig.durationMin,
        marksPerQ: db.examConfig.marksPerQ,
        active: db.examConfig.active,
        questionCount: db.examConfig.questions.length,
      },
      authStatus: {
        adminConfigured: isAdminConfigured(),
        envOverride: Boolean(getEnvAdminCredentials()),
        staffConfigured: Boolean(db.credentials.staffHash),
        branchCount: db.credentials.branches.length,
      },
    });
  });

  app.get('/api/public/verify/:regNo', (req, res) => {
    const regNo = cleanString(req.params.regNo, 64).toLowerCase();
    if (!regNo) {
      res.status(400).json({ error: 'Registration number is required' });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.regNo.toLowerCase() === regNo);
    if (!student) {
      res.json({ found: false });
      return;
    }
    const summary = computeStudentTotals(student);
    res.json({
      found: true,
      student: {
        regNo: student.regNo,
        certNo: student.certNo || `CERT${student.regNo.replace(/\D/g, '') || '001'}`,
        name: student.name,
        fatherName: student.fatherName || '-',
        course: student.course,
        batch: student.batch || 'Regular',
        admissionDate: student.admissionDate || '-',
        issueDate: student.issueDate || '',
        courseStatus: student.courseStatus,
        examStatus: student.examStatus,
        marksCardStatus: student.marksCardStatus,
        total: summary.total,
        maxTotal: summary.maxTotal,
        percentage: summary.percentage,
        grade: summary.grade,
        photo: student.photo || '',
        branch: student.branch || 'Main',
      },
    });
  });

  app.post('/api/public/inquiry', (req, res) => {
    const name = cleanString(req.body?.name, 120);
    const phone = cleanString(req.body?.phone, 30);
    const email = cleanString(req.body?.email, 120);
    const course = cleanString(req.body?.course, 160);
    const message = cleanString(req.body?.message, 600);

    if (!name || !phone || !course) {
      res.status(400).json({ error: 'Name, phone number, and course are required.' });
      return;
    }
    if (!/^[0-9+\-\s]{7,20}$/.test(phone)) {
      res.status(400).json({ error: 'Please enter a valid phone number.' });
      return;
    }

    const db = loadDb();
    const inquiry = {
      id: `inq-${crypto.randomBytes(6).toString('hex')}`,
      name,
      phone,
      email,
      course,
      message,
      status: 'New' as const,
      createdAt: new Date().toISOString(),
    };
    db.inquiries.unshift(inquiry);
    saveDb(db);
    res.status(201).json({ ok: true, inquiry });
  });

  app.post('/api/public/exam/start', (req, res) => {
    const regNoRaw = cleanString(req.body?.regNo, 64);
    const dateVal = cleanString(req.body?.date, 20);
    const db = loadDb();

    if (!db.examConfig.active) {
      res.status(403).json({ error: 'Exam is currently locked by Admin.' });
      return;
    }
    const student = db.students.find((s) => s.regNo.toLowerCase() === regNoRaw.toLowerCase());
    if (!student) {
      res.status(404).json({ error: 'Invalid Register No. Record not found in institute database.' });
      return;
    }
    if (!dateVal || dateVal !== db.examConfig.date) {
      res.status(400).json({
        error: `Scheduled Exam Date is ${db.examConfig.date}. Please enter the exact scheduled date.`,
      });
      return;
    }
    if (!db.examConfig.questions.length) {
      res.status(400).json({ error: 'No questions have been configured yet.' });
      return;
    }

    const lockKey = getExamLockKey(student.regNo, dateVal);
    const lock = db.examLocks[lockKey];
    if (lock && lock.status === 'COMPLETED') {
      res.status(403).json({
        error: 'Exam already completed — re-login is blocked. Ask Admin to re-open your exam.',
      });
      return;
    }

    const safeQuestions = db.examConfig.questions.map(({ id, q, A, B, C, D }) => ({
      id,
      q,
      A,
      B,
      C,
      D,
    }));

    res.json({
      student: { regNo: student.regNo, name: student.name, course: student.course },
      exam: {
        title: db.examConfig.title,
        date: db.examConfig.date,
        durationMin: db.examConfig.durationMin,
        marksPerQ: db.examConfig.marksPerQ,
        questions: safeQuestions,
      },
    });
  });

  app.post('/api/public/exam/submit', (req, res) => {
    const regNoRaw = cleanString(req.body?.regNo, 64);
    const dateVal = cleanString(req.body?.date, 20);
    const answers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
    const isTimeOut = Boolean(req.body?.isTimeOut);

    const db = loadDb();
    const student = db.students.find((s) => s.regNo.toLowerCase() === regNoRaw.toLowerCase());
    if (!student) {
      res.status(404).json({ error: 'Student record not found.' });
      return;
    }
    if (!dateVal || dateVal !== db.examConfig.date) {
      res.status(400).json({ error: 'Exam date does not match the active schedule.' });
      return;
    }

    const lockKey = getExamLockKey(student.regNo, dateVal);
    const existingLock = db.examLocks[lockKey];
    if (existingLock && existingLock.status === 'COMPLETED') {
      res.status(403).json({ error: 'Exam already submitted for this schedule.' });
      return;
    }

    let correct = 0;
    for (const q of db.examConfig.questions) {
      const picked = String(answers[String(q.id)] || '').toUpperCase();
      if (picked === q.ans) correct++;
    }

    const totalQ = db.examConfig.questions.length;
    const score = correct * db.examConfig.marksPerQ;
    const maxScore = totalQ * db.examConfig.marksPerQ;
    const prevAttempts = existingLock?.attempts || 0;
    const now = new Date().toISOString();

    db.examLocks[lockKey] = {
      key: lockKey,
      regNo: student.regNo,
      studentName: student.name,
      date: dateVal,
      status: 'COMPLETED',
      attempts: prevAttempts + 1,
      score,
      maxScore,
      updatedAt: now,
    };

    const resultRecord = {
      id: `res-${crypto.randomBytes(6).toString('hex')}`,
      regNo: student.regNo,
      name: student.name,
      date: dateVal,
      score,
      maxScore,
      correct,
      totalQ,
      isTimeOut,
      at: now,
    };
    db.examResults.unshift(resultRecord);
    student.examStatus = 'Appeared';
    saveDb(db);

    res.json({ result: resultRecord });
  });

  // ---------- Auth API ----------
  app.get('/api/auth/status', (_req, res) => {
    const db = loadDb();
    res.json({
      adminConfigured: isAdminConfigured(),
      envOverride: Boolean(getEnvAdminCredentials()),
      staffConfigured: Boolean(db.credentials.staffHash),
      branchCount: db.credentials.branches.length,
    });
  });

  app.post('/api/auth/setup-admin', (req, res) => {
    if (isAdminConfigured()) {
      res.status(403).json({ error: 'Admin account is already configured.' });
      return;
    }

    const adminUsername = cleanString(req.body?.username || 'admin', 60);
    const adminPassword = String(req.body?.password || '');
    const staffPassword = String(req.body?.staffPassword || '');
    const branchCode = cleanString(req.body?.branchCode || 'SUB01', 30).toUpperCase();
    const branchName = cleanString(req.body?.branchName || 'Mariyammanahalli Sub Branch', 120);
    const branchPassword = String(req.body?.branchPassword || '');
    const studentDefaultPassword = String(req.body?.studentDefaultPassword || '');

    if (!adminUsername || adminPassword.length < 6) {
      res.status(400).json({ error: 'Admin username and a password of at least 6 characters are required.' });
      return;
    }

    const db = loadDb();
    db.credentials.adminUsername = adminUsername;
    db.credentials.adminHash = hashPassword(adminPassword);

    if (staffPassword.length >= 4) {
      db.credentials.staffHash = hashPassword(staffPassword);
    }
    if (branchCode && branchPassword.length >= 4) {
      db.credentials.branches = [
        {
          code: branchCode,
          name: branchName || branchCode,
          passwordHash: hashPassword(branchPassword),
          createdAt: new Date().toISOString(),
        },
      ];
    }
    if (studentDefaultPassword.length >= 4) {
      db.credentials.studentDefaultHash = hashPassword(studentDefaultPassword);
    }

    saveDb(db);

    const userBase: Omit<AuthUser, 'permissions'> = {
      role: 'admin',
      name: 'Admin (Head Office)',
      username: adminUsername,
    };
    const token = createSession(userBase);
    res.status(201).json({
      token,
      user: {
        ...userBase,
        permissions: getPermissionsForRole('admin', db.visibility),
      },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const role = cleanString(req.body?.role, 20) as UserRole;
    const username = cleanString(req.body?.username, 80);
    const password = String(req.body?.password || '');

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const db = loadDb();
    let userBase: Omit<AuthUser, 'permissions'> | null = null;

    if (role === 'admin') {
      const envCred = getEnvAdminCredentials();
      if (envCred) {
        if (
          username.toLowerCase() === envCred.username.toLowerCase() &&
          safeCompareText(password, envCred.password)
        ) {
          userBase = { role: 'admin', name: 'Admin (Head Office)', username: envCred.username };
        }
      } else if (
        db.credentials.adminHash &&
        username.toLowerCase() === db.credentials.adminUsername.toLowerCase() &&
        verifyPassword(password, db.credentials.adminHash)
      ) {
        userBase = { role: 'admin', name: 'Admin (Head Office)', username: db.credentials.adminUsername };
      } else if (!db.credentials.adminHash) {
        res.status(403).json({ error: 'Admin account not set up yet. Complete first-run setup.' });
        return;
      }
    } else if (role === 'subbranch') {
      const branch = db.credentials.branches.find((b) => b.code.toLowerCase() === username.toLowerCase());
      if (branch && verifyPassword(password, branch.passwordHash)) {
        userBase = {
          role: 'subbranch',
          name: branch.name || branch.code,
          username: branch.code,
          branchCode: branch.code,
        };
      }
    } else if (role === 'staff') {
      if (
        db.credentials.staffHash &&
        username.toLowerCase() === db.credentials.staffUsername.toLowerCase() &&
        verifyPassword(password, db.credentials.staffHash)
      ) {
        userBase = {
          role: 'staff',
          name: 'Teacher / Trainer',
          username: db.credentials.staffUsername,
        };
      }
    } else if (role === 'student') {
      const student = db.students.find((s) => s.regNo.toLowerCase() === username.toLowerCase());
      if (student) {
        const customHash = db.credentials.studentCustomHashes[student.regNo.toUpperCase()];
        const ok = customHash
          ? verifyPassword(password, customHash)
          : verifyPassword(password, db.credentials.studentDefaultHash);
        if (ok) {
          userBase = {
            role: 'student',
            name: student.name,
            username: student.regNo,
            regNo: student.regNo,
          };
        }
      }
    }

    if (!userBase) {
      res.status(401).json({ error: 'Invalid credentials. Please check your role, ID, and password.' });
      return;
    }

    const token = createSession(userBase);
    res.json({
      token,
      user: {
        ...userBase,
        permissions: getPermissionsForRole(userBase.role, db.visibility),
      },
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.authToken) sessions.delete(req.authToken);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // ---------- Protected Dashboard Summary ----------
  app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const todayDate = cleanString(req.query.date, 20) || new Date().toISOString().slice(0, 10);
    const isStudent = req.authUser?.role === 'student';

    const scopedStudents = isStudent
      ? db.students.filter((s) => s.regNo === req.authUser?.regNo)
      : db.students;

    const totalFees = scopedStudents.reduce((acc, s) => acc + Number(s.totalFee || 0), 0);
    const feeCollected = scopedStudents.reduce((acc, s) => acc + Number(s.paidFee || 0), 0);
    const completedStudents = scopedStudents.filter((s) => s.courseStatus === 'Completed').length;
    const pursuingStudents = scopedStudents.filter((s) => s.courseStatus === 'Pursuing').length;
    const marksCardsIssued = scopedStudents.filter((s) => s.marksCardStatus === 'Issued').length;
    const todayAtt = db.attendance[todayDate] || {};
    const presentToday = scopedStudents.filter((s) => todayAtt[s.regNo] === 'P').length;

    const courseMap = new Map<string, { count: number; feeCollected: number }>();
    for (const s of scopedStudents) {
      const prev = courseMap.get(s.course) || { count: 0, feeCollected: 0 };
      courseMap.set(s.course, {
        count: prev.count + 1,
        feeCollected: prev.feeCollected + Number(s.paidFee || 0),
      });
    }
    const courseBreakdown = Array.from(courseMap.entries()).map(([course, data]) => ({
      course,
      ...data,
    }));

    const recentAdmissions = [...scopedStudents]
      .sort((a, b) => String(b.admissionDate || '').localeCompare(String(a.admissionDate || '')))
      .slice(0, 5)
      .map((s) => sanitizeStudentForOutput(s, db.credentials.studentCustomHashes));

    res.json({
      totalStudents: scopedStudents.length,
      completedStudents,
      pursuingStudents,
      feeCollected,
      totalFees,
      pendingFees: Math.max(0, totalFees - feeCollected),
      marksCardsIssued,
      presentToday,
      totalInquiries: isStudent ? 0 : db.inquiries.length,
      newInquiries: isStudent ? 0 : db.inquiries.filter((i) => i.status === 'New').length,
      examAttempts: isStudent
        ? db.examResults.filter((r) => r.regNo === req.authUser?.regNo).length
        : db.examResults.length,
      activeCourses: db.courses.length,
      todayDate,
      courseBreakdown,
      recentAdmissions,
    });
  });

  // ---------- Students API ----------
  app.get('/api/students', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const list =
      user.role === 'student'
        ? db.students.filter((s) => s.regNo === user.regNo)
        : db.students;
    res.json(list.map((s) => sanitizeStudentForOutput(s, db.credentials.studentCustomHashes)));
  });

  app.post('/api/students', requireAuth, requireTab('admission'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const regNo = cleanString(req.body?.regNo, 40).toUpperCase();
    const name = cleanString(req.body?.name, 140);
    const phone = cleanString(req.body?.phone, 30);
    const course = cleanString(req.body?.course, 180);

    if (!regNo || !name || !phone || !course) {
      res.status(400).json({ error: 'Reg No, Full Name, Mobile Number, and Course are required.' });
      return;
    }
    if (db.students.some((s) => s.regNo.toLowerCase() === regNo.toLowerCase())) {
      res.status(409).json({ error: `Registration number "${regNo}" already exists.` });
      return;
    }

    const totalFee = cleanNumber(req.body?.totalFee, 0, 1000000);
    const paidFee = cleanNumber(req.body?.paidFee, 0, 1000000);
    const admissionDate = cleanString(req.body?.admissionDate, 20) || new Date().toISOString().slice(0, 10);
    const numericPart = regNo.replace(/\D/g, '') || String(Date.now()).slice(-6);

    const student: StudentRecord = {
      regNo,
      name,
      fatherName: cleanString(req.body?.fatherName, 140),
      motherName: cleanString(req.body?.motherName, 140),
      dob: cleanString(req.body?.dob, 20),
      gender: cleanString(req.body?.gender || 'Male', 20),
      phone,
      email: cleanString(req.body?.email, 140),
      qualification: cleanString(req.body?.qualification, 80),
      aadhaar: cleanString(req.body?.aadhaar, 32),
      branch: cleanString(req.body?.branch || req.authUser?.branchCode || 'Main', 50),
      address: cleanString(req.body?.address, 400),
      course,
      batch: cleanString(req.body?.batch || 'Regular', 80),
      admissionDate,
      totalFee,
      paidFee,
      examStatus: 'Not Appeared',
      courseStatus: 'Pursuing',
      marksCardStatus: 'Not Issued',
      issueDate: '',
      certNo: `CERT${numericPart}`,
      marksSheetNo: `MS-${new Date().getFullYear()}-${numericPart.slice(-4)}`,
      marks: { sub1: 0, sub2: 0, sub3: 0, sub4: 0 },
      photo: cleanMedia(req.body?.photo),
      docId: cleanMedia(req.body?.docId),
      docEdu: cleanMedia(req.body?.docEdu),
      createdAt: new Date().toISOString(),
    };

    db.students.unshift(student);

    if (paidFee > 0) {
      const receiptSeq = String(db.feeTransactions.length + 1).padStart(4, '0');
      db.feeTransactions.unshift({
        id: `txn-${crypto.randomBytes(5).toString('hex')}`,
        receiptNo: `RCP-${new Date().getFullYear()}-${receiptSeq}`,
        regNo: student.regNo,
        studentName: student.name,
        course: student.course,
        amount: paidFee,
        mode: cleanString(req.body?.paymentMode || 'Cash', 40),
        note: 'Initial admission payment',
        paidAt: new Date().toISOString(),
        recordedBy: req.authUser?.name || 'Admin',
      });
    }

    if (req.body?.inquiryId) {
      const inq = db.inquiries.find((i) => i.id === req.body.inquiryId);
      if (inq) inq.status = 'Enrolled';
    }

    saveDb(db);
    res.status(201).json(sanitizeStudentForOutput(student, db.credentials.studentCustomHashes));
  });

  app.put('/api/students/:regNo', requireAuth, requireTab('students'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const regNo = cleanString(req.params.regNo, 64);
    const student = db.students.find((s) => s.regNo.toLowerCase() === regNo.toLowerCase());
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const body = req.body || {};
    if (body.name !== undefined) student.name = cleanString(body.name, 140) || student.name;
    if (body.fatherName !== undefined) student.fatherName = cleanString(body.fatherName, 140);
    if (body.motherName !== undefined) student.motherName = cleanString(body.motherName, 140);
    if (body.dob !== undefined) student.dob = cleanString(body.dob, 20);
    if (body.gender !== undefined) student.gender = cleanString(body.gender, 20);
    if (body.phone !== undefined) student.phone = cleanString(body.phone, 30);
    if (body.email !== undefined) student.email = cleanString(body.email, 140);
    if (body.qualification !== undefined) student.qualification = cleanString(body.qualification, 80);
    if (body.aadhaar !== undefined) student.aadhaar = cleanString(body.aadhaar, 32);
    if (body.branch !== undefined) student.branch = cleanString(body.branch, 50);
    if (body.address !== undefined) student.address = cleanString(body.address, 400);
    if (body.course !== undefined) student.course = cleanString(body.course, 180) || student.course;
    if (body.batch !== undefined) student.batch = cleanString(body.batch, 80);
    if (body.admissionDate !== undefined) student.admissionDate = cleanString(body.admissionDate, 20);
    if (body.totalFee !== undefined) student.totalFee = cleanNumber(body.totalFee, 0, 1000000);
    if (body.examStatus !== undefined) student.examStatus = cleanString(body.examStatus, 40);
    if (body.courseStatus !== undefined) student.courseStatus = cleanString(body.courseStatus, 40);
    if (body.marksCardStatus !== undefined) student.marksCardStatus = cleanString(body.marksCardStatus, 40);
    if (body.issueDate !== undefined) student.issueDate = cleanString(body.issueDate, 20);
    if (body.certNo !== undefined) student.certNo = cleanString(body.certNo, 60);
    if (body.marksSheetNo !== undefined) student.marksSheetNo = cleanString(body.marksSheetNo, 60);
    if (body.photo !== undefined && body.photo !== '') {
      const clean = cleanMedia(body.photo);
      if (clean) student.photo = clean;
    }
    if (body.docId !== undefined && body.docId !== '') {
      const clean = cleanMedia(body.docId);
      if (clean) student.docId = clean;
    }
    if (body.docEdu !== undefined && body.docEdu !== '') {
      const clean = cleanMedia(body.docEdu);
      if (clean) student.docEdu = clean;
    }

    saveDb(db);
    res.json(sanitizeStudentForOutput(student, db.credentials.studentCustomHashes));
  });

  app.delete('/api/students/:regNo', requireAuth, requireTab('students'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const regNo = cleanString(req.params.regNo, 64);
    const idx = db.students.findIndex((s) => s.regNo.toLowerCase() === regNo.toLowerCase());
    if (idx === -1) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    const removed = db.students[idx];
    db.students.splice(idx, 1);
    delete db.credentials.studentCustomHashes[removed.regNo.toUpperCase()];
    saveDb(db);
    res.json({ ok: true, regNo: removed.regNo });
  });

  // ---------- Marks & Status API ----------
  app.put('/api/students/:regNo/marks', requireAuth, requireTab('marks'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const regNo = cleanString(req.params.regNo, 64);
    const student = db.students.find((s) => s.regNo.toLowerCase() === regNo.toLowerCase());
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const body = req.body || {};
    if (body.examStatus !== undefined) student.examStatus = cleanString(body.examStatus, 40);
    if (body.courseStatus !== undefined) student.courseStatus = cleanString(body.courseStatus, 40);
    if (body.marksCardStatus !== undefined) student.marksCardStatus = cleanString(body.marksCardStatus, 40);
    if (body.issueDate !== undefined) student.issueDate = cleanString(body.issueDate, 20);
    if (body.certNo !== undefined) student.certNo = cleanString(body.certNo, 60);
    if (body.marksSheetNo !== undefined) student.marksSheetNo = cleanString(body.marksSheetNo, 60);

    if (body.marks && typeof body.marks === 'object') {
      student.marks = {
        sub1: cleanNumber(body.marks.sub1, 0, 100),
        sub2: cleanNumber(body.marks.sub2, 0, 100),
        sub3: cleanNumber(body.marks.sub3, 0, 100),
        sub4: cleanNumber(body.marks.sub4, 0, 100),
      };
    }

    if (Array.isArray(body.customSubjects)) {
      const cleaned: SubjectMark[] = body.customSubjects.slice(0, 16).map((item: unknown, i: number) => {
        const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          code: cleanString(rec.code || `MCEC-10${i + 1}`, 24),
          name: cleanString(rec.name || `Subject ${i + 1}`, 120),
          max: cleanNumber(rec.max, 1, 500),
          theory: cleanNumber(rec.theory, 0, 500),
          practical: cleanNumber(rec.practical, 0, 500),
        };
      });
      student.customSubjects = cleaned;
    }

    saveDb(db);
    res.json(sanitizeStudentForOutput(student, db.credentials.studentCustomHashes));
  });

  // ---------- Attendance API ----------
  app.get('/api/attendance', requireAuth, requireTab('attendance'), (req, res) => {
    const db = loadDb();
    const date = cleanString(req.query.date, 20) || new Date().toISOString().slice(0, 10);
    const records = db.attendance[date] || {};
    const totals: Record<string, { present: number; absent: number; totalDays: number }> = {};

    for (const s of db.students) {
      let present = 0;
      let absent = 0;
      for (const day of Object.values(db.attendance)) {
        if (day[s.regNo] === 'P') present++;
        else if (day[s.regNo] === 'A') absent++;
      }
      totals[s.regNo] = { present, absent, totalDays: present + absent };
    }

    res.json({ date, records, totals });
  });

  app.post('/api/attendance', requireAuth, requireTab('attendance'), (req, res) => {
    const date = cleanString(req.body?.date, 20);
    const records = req.body?.records;
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !records || typeof records !== 'object') {
      res.status(400).json({ error: 'Valid date (YYYY-MM-DD) and attendance records are required.' });
      return;
    }

    const db = loadDb();
    const sanitized: Record<string, 'P' | 'A'> = {};
    for (const s of db.students) {
      const val = records[s.regNo];
      if (val === 'P' || val === 'A') {
        sanitized[s.regNo] = val;
      }
    }
    db.attendance[date] = sanitized;
    saveDb(db);
    res.json({ ok: true, date, count: Object.keys(sanitized).length });
  });

  // ---------- Courses & Fees API ----------
  app.get('/api/courses', requireAuth, (_req, res) => {
    const db = loadDb();
    res.json(db.courses);
  });

  app.post('/api/courses', requireAuth, requireTab('courses'), (req, res) => {
    const name = cleanString(req.body?.name, 180);
    const duration = cleanString(req.body?.duration || '3 Months', 60);
    const fee = cleanNumber(req.body?.fee, 0, 1000000);
    const category = cleanString(req.body?.category || 'General', 60);
    const description = cleanString(req.body?.description || '', 400);

    if (!name) {
      res.status(400).json({ error: 'Course name is required.' });
      return;
    }
    const db = loadDb();
    if (db.courses.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      res.status(409).json({ error: 'A course with this name already exists.' });
      return;
    }
    const course = { id: Date.now(), name, duration, fee, category, description };
    db.courses.push(course);
    saveDb(db);
    res.status(201).json(course);
  });

  app.put('/api/courses/:id', requireAuth, requireTab('courses'), (req, res) => {
    const id = Number(req.params.id);
    const db = loadDb();
    const course = db.courses.find((c) => c.id === id);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    if (req.body?.name !== undefined) course.name = cleanString(req.body.name, 180) || course.name;
    if (req.body?.duration !== undefined) course.duration = cleanString(req.body.duration, 60);
    if (req.body?.fee !== undefined) course.fee = cleanNumber(req.body.fee, 0, 1000000);
    if (req.body?.category !== undefined) course.category = cleanString(req.body.category, 60);
    if (req.body?.description !== undefined) course.description = cleanString(req.body.description, 400);
    saveDb(db);
    res.json(course);
  });

  app.delete('/api/courses/:id', requireAuth, requireTab('courses'), (req, res) => {
    const id = Number(req.params.id);
    const db = loadDb();
    const idx = db.courses.findIndex((c) => c.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    db.courses.splice(idx, 1);
    saveDb(db);
    res.json({ ok: true });
  });

  // ---------- Fees & Receipts API ----------
  app.get('/api/fees', requireAuth, requireTab('fees'), (_req, res) => {
    const db = loadDb();
    res.json({
      students: db.students.map((s) => sanitizeStudentForOutput(s, db.credentials.studentCustomHashes)),
      transactions: db.feeTransactions,
    });
  });

  app.post('/api/fees/:regNo/pay', requireAuth, requireTab('fees'), (req: AuthedRequest, res) => {
    const regNo = cleanString(req.params.regNo, 64);
    const amount = cleanNumber(req.body?.amount, 1, 1000000);
    const mode = cleanString(req.body?.mode || 'Cash', 40);
    const note = cleanString(req.body?.note || 'Fee installment payment', 200);

    if (!amount || amount <= 0) {
      res.status(400).json({ error: 'Please enter a valid payment amount greater than zero.' });
      return;
    }

    const db = loadDb();
    const student = db.students.find((s) => s.regNo.toLowerCase() === regNo.toLowerCase());
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    student.paidFee = Number(student.paidFee || 0) + amount;
    const seq = String(db.feeTransactions.length + 1).padStart(4, '0');
    const tx = {
      id: `txn-${crypto.randomBytes(5).toString('hex')}`,
      receiptNo: `RCP-${new Date().getFullYear()}-${seq}`,
      regNo: student.regNo,
      studentName: student.name,
      course: student.course,
      amount,
      mode,
      note,
      paidAt: new Date().toISOString(),
      recordedBy: req.authUser?.name || 'Admin',
    };
    db.feeTransactions.unshift(tx);
    saveDb(db);
    res.status(201).json({ transaction: tx, student: sanitizeStudentForOutput(student, db.credentials.studentCustomHashes) });
  });

  // ---------- Inquiries API ----------
  app.get('/api/inquiries', requireAuth, requireTab('inquiries'), (_req, res) => {
    const db = loadDb();
    res.json(db.inquiries);
  });

  app.put('/api/inquiries/:id', requireAuth, requireTab('inquiries'), (req, res) => {
    const db = loadDb();
    const inq = db.inquiries.find((i) => i.id === req.params.id);
    if (!inq) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    const status = cleanString(req.body?.status, 20);
    if (status === 'New' || status === 'Contacted' || status === 'Enrolled') {
      inq.status = status;
    }
    saveDb(db);
    res.json(inq);
  });

  app.delete('/api/inquiries/:id', requireAuth, requireTab('inquiries'), (req, res) => {
    const db = loadDb();
    const idx = db.inquiries.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    db.inquiries.splice(idx, 1);
    saveDb(db);
    res.json({ ok: true });
  });

  // ---------- Online Exam Admin API ----------
  app.get('/api/exam/config', requireAuth, requireTab('examBuilder'), (_req, res) => {
    const db = loadDb();
    res.json(db.examConfig);
  });

  app.put('/api/exam/config', requireAuth, requireTab('examBuilder'), (req, res) => {
    const db = loadDb();
    const body = req.body || {};
    db.examConfig.title = cleanString(body.title, 180) || db.examConfig.title;
    db.examConfig.date = cleanString(body.date, 20) || db.examConfig.date;
    db.examConfig.durationMin = cleanNumber(body.durationMin, 1, 300);
    db.examConfig.marksPerQ = cleanNumber(body.marksPerQ, 1, 100);
    db.examConfig.active = Boolean(body.active);
    saveDb(db);
    res.json(db.examConfig);
  });

  app.post('/api/exam/questions', requireAuth, requireTab('examBuilder'), (req, res) => {
    const q = cleanString(req.body?.q, 600);
    const A = cleanString(req.body?.A, 250);
    const B = cleanString(req.body?.B, 250);
    const C = cleanString(req.body?.C, 250);
    const D = cleanString(req.body?.D, 250);
    const ans = cleanString(req.body?.ans, 1).toUpperCase();

    if (!q || !A || !B || !C || !D || !['A', 'B', 'C', 'D'].includes(ans)) {
      res.status(400).json({ error: 'Question, all 4 options, and valid answer (A–D) are required.' });
      return;
    }

    const db = loadDb();
    const question: ExamQuestion = {
      id: Date.now(),
      q,
      A,
      B,
      C,
      D,
      ans: ans as 'A' | 'B' | 'C' | 'D',
    };
    db.examConfig.questions.push(question);
    saveDb(db);
    res.status(201).json(question);
  });

  app.delete('/api/exam/questions/:id', requireAuth, requireTab('examBuilder'), (req, res) => {
    const id = Number(req.params.id);
    const db = loadDb();
    const idx = db.examConfig.questions.findIndex((q) => q.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    db.examConfig.questions.splice(idx, 1);
    saveDb(db);
    res.json({ ok: true });
  });

  app.get('/api/exam/locks', requireAuth, requireTab('examBuilder'), (_req, res) => {
    const db = loadDb();
    const locks = Object.values(db.examLocks).map((lock) => {
      const st = db.students.find((s) => s.regNo.toUpperCase() === lock.regNo.toUpperCase());
      return {
        ...lock,
        studentName: st?.name || lock.studentName || '-',
      };
    });
    res.json({ locks, results: db.examResults });
  });

  app.put('/api/exam/locks/:key', requireAuth, requireTab('examBuilder'), (req, res) => {
    const key = cleanString(req.params.key, 120);
    const status = cleanString(req.body?.status, 20);
    const db = loadDb();
    const lock = db.examLocks[key];
    if (!lock) {
      res.status(404).json({ error: 'Exam lock record not found.' });
      return;
    }
    if (status === 'OPEN' || status === 'COMPLETED') {
      lock.status = status;
      lock.updatedAt = new Date().toISOString();
    }
    saveDb(db);
    res.json(lock);
  });

  // ---------- Access Control, Credentials & Visibility API ----------
  app.get('/api/access/overview', requireAuth, requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json({
      adminUsername: getEnvAdminCredentials()?.username || db.credentials.adminUsername,
      envOverride: Boolean(getEnvAdminCredentials()),
      staffUsername: db.credentials.staffUsername,
      staffConfigured: Boolean(db.credentials.staffHash),
      studentDefaultConfigured: Boolean(db.credentials.studentDefaultHash),
      branches: db.credentials.branches.map((b) => ({
        code: b.code,
        name: b.name,
        createdAt: b.createdAt,
      })),
      visibility: db.visibility,
      students: db.students.map((s) => ({
        regNo: s.regNo,
        name: s.name,
        hasCustomPassword: Boolean(db.credentials.studentCustomHashes[s.regNo.toUpperCase()]),
      })),
    });
  });

  app.put('/api/access/roles', requireAuth, requireAdmin, (req, res) => {
    const db = loadDb();
    const {
      adminUsername,
      adminPassword,
      staffUsername,
      staffPassword,
      studentDefaultPassword,
    } = req.body || {};

    if (!getEnvAdminCredentials()) {
      if (adminUsername) db.credentials.adminUsername = cleanString(adminUsername, 60);
      if (adminPassword && String(adminPassword).length >= 6) {
        db.credentials.adminHash = hashPassword(String(adminPassword));
      } else if (adminPassword) {
        res.status(400).json({ error: 'Admin password must be at least 6 characters.' });
        return;
      }
    }

    if (staffUsername) db.credentials.staffUsername = cleanString(staffUsername, 60);
    if (staffPassword) {
      if (String(staffPassword).length < 4) {
        res.status(400).json({ error: 'Staff password must be at least 4 characters.' });
        return;
      }
      db.credentials.staffHash = hashPassword(String(staffPassword));
    }

    if (studentDefaultPassword) {
      if (String(studentDefaultPassword).length < 4) {
        res.status(400).json({ error: 'Default student password must be at least 4 characters.' });
        return;
      }
      db.credentials.studentDefaultHash = hashPassword(String(studentDefaultPassword));
    }

    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/access/branches', requireAuth, requireAdmin, (req, res) => {
    const code = cleanString(req.body?.code, 30).toUpperCase();
    const name = cleanString(req.body?.name || code, 120);
    const password = String(req.body?.password || '');

    if (!code) {
      res.status(400).json({ error: 'Branch code is required.' });
      return;
    }

    const db = loadDb();
    const existing = db.credentials.branches.find((b) => b.code.toUpperCase() === code);
    if (existing) {
      existing.name = name || existing.name;
      if (password) {
        if (password.length < 4) {
          res.status(400).json({ error: 'Branch password must be at least 4 characters.' });
          return;
        }
        existing.passwordHash = hashPassword(password);
      }
    } else {
      if (password.length < 4) {
        res.status(400).json({ error: 'A password of at least 4 characters is required for a new branch.' });
        return;
      }
      db.credentials.branches.push({
        code,
        name,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      });
    }
    saveDb(db);
    res.json({
      branches: db.credentials.branches.map((b) => ({
        code: b.code,
        name: b.name,
        createdAt: b.createdAt,
      })),
    });
  });

  app.delete('/api/access/branches/:code', requireAuth, requireAdmin, (req, res) => {
    const code = cleanString(req.params.code, 30).toUpperCase();
    const db = loadDb();
    db.credentials.branches = db.credentials.branches.filter((b) => b.code.toUpperCase() !== code);
    saveDb(db);
    res.json({ ok: true });
  });

  app.put('/api/access/students/:regNo/password', requireAuth, requireAdmin, (req, res) => {
    const regNo = cleanString(req.params.regNo, 64).toUpperCase();
    const password = String(req.body?.password || '');
    const db = loadDb();
    const exists = db.students.some((s) => s.regNo.toUpperCase() === regNo);
    if (!exists) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    if (!password) {
      delete db.credentials.studentCustomHashes[regNo];
    } else if (password.length < 4) {
      res.status(400).json({ error: 'Student password must be at least 4 characters.' });
      return;
    } else {
      db.credentials.studentCustomHashes[regNo] = hashPassword(password);
    }

    saveDb(db);
    res.json({ ok: true, hasCustomPassword: Boolean(password) });
  });

  app.put('/api/access/visibility', requireAuth, requireAdmin, (req, res) => {
    const incoming = req.body?.visibility;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'Visibility matrix is required.' });
      return;
    }
    const db = loadDb();
    const defaults = createDefaultVisibility();
    for (const role of ['subbranch', 'staff', 'student'] as const) {
      if (incoming[role] && typeof incoming[role] === 'object') {
        const next = { ...defaults[role] };
        for (const tab of ALL_TABS) {
          if (typeof incoming[role][tab] === 'boolean') {
            next[tab] = incoming[role][tab];
          }
        }
        db.visibility[role] = next;
      }
    }
    saveDb(db);
    res.json({ visibility: db.visibility });
  });

  // ---------- Live Home Page CMS & Branding API ----------
  app.put('/api/cms', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'admin' && !user.permissions.homeCms) {
      res.status(403).json({ error: 'Access denied for Home Page CMS' });
      return;
    }

    const db = loadDb();
    const b = req.body || {};

    if (b.instituteName !== undefined) db.homeCms.instituteName = cleanString(b.instituteName, 160) || db.homeCms.instituteName;
    if (b.tagline !== undefined) db.homeCms.tagline = cleanString(b.tagline, 120);
    if (b.heroTitle !== undefined) db.homeCms.heroTitle = cleanString(b.heroTitle, 180) || db.homeCms.heroTitle;
    if (b.heroSubtitle !== undefined) db.homeCms.heroSubtitle = cleanString(b.heroSubtitle, 400);
    if (b.heroHighlights !== undefined) db.homeCms.heroHighlights = cleanString(b.heroHighlights, 300);
    if (b.address !== undefined) db.homeCms.address = cleanString(b.address, 400);
    if (b.phone !== undefined) db.homeCms.phone = cleanString(b.phone, 40);
    if (b.email !== undefined) db.homeCms.email = cleanString(b.email, 140);
    if (b.licenseNo !== undefined) db.homeCms.licenseNo = cleanString(b.licenseNo, 120);
    if (b.regNo !== undefined) db.homeCms.regNo = cleanString(b.regNo, 120);
    if (b.uanNo !== undefined) db.homeCms.uanNo = cleanString(b.uanNo, 120);
    if (b.footerText !== undefined) db.homeCms.footerText = cleanString(b.footerText, 240);

    if (b.customLogo !== undefined) {
      db.homeCms.customLogo = b.customLogo === '' ? '' : cleanMedia(b.customLogo);
    }
    if (b.directorSignature !== undefined) {
      db.homeCms.directorSignature = b.directorSignature === '' ? '' : cleanMedia(b.directorSignature);
    }
    if (Array.isArray(b.trainingImages)) {
      db.homeCms.trainingImages = b.trainingImages
        .slice(0, 12)
        .map((u: unknown) => cleanMedia(u))
        .filter(Boolean);
    }
    if (Array.isArray(b.brochureImages)) {
      db.homeCms.brochureImages = b.brochureImages
        .slice(0, 12)
        .map((u: unknown) => cleanMedia(u))
        .filter(Boolean);
    }
    if (Array.isArray(b.videos)) {
      const cleanedVideos: HomeCmsVideo[] = [];
      for (const v of b.videos.slice(0, 8)) {
        if (!v || typeof v !== 'object') continue;
        const rec = v as Record<string, unknown>;
        const rawSrc = String(rec.src || '').trim();
        const yt = toYouTubeEmbedUrl(rawSrc);
        if (yt) {
          cleanedVideos.push({
            id: cleanString(rec.id || `vid-${Date.now()}`, 40),
            title: cleanString(rec.title || 'Institute Video', 100),
            type: 'youtube',
            src: yt,
          });
        } else if (isValidMediaUrl(rawSrc)) {
          cleanedVideos.push({
            id: cleanString(rec.id || `vid-${Date.now()}`, 40),
            title: cleanString(rec.title || 'Institute Video', 100),
            type: rec.type === 'poster' ? 'poster' : 'video',
            src: rawSrc,
          });
        }
      }
      db.homeCms.videos = cleanedVideos;
    }

    saveDb(db);
    res.json({ homeCms: db.homeCms });
  });

  // ---------- Backup, Sync Settings & CSV Export API ----------
  app.get('/api/settings/backup', requireAuth, requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json({
      exportedAt: new Date().toISOString(),
      data: {
        students: db.students,
        attendance: db.attendance,
        courses: db.courses,
        feeTransactions: db.feeTransactions,
        inquiries: db.inquiries,
        examConfig: db.examConfig,
        examLocks: db.examLocks,
        examResults: db.examResults,
        visibility: db.visibility,
        homeCms: db.homeCms,
        supabaseSettings: db.supabaseSettings,
      },
    });
  });

  app.post('/api/settings/restore', requireAuth, requireAdmin, (req, res) => {
    const payload = req.body?.data;
    if (!payload || typeof payload !== 'object') {
      res.status(400).json({ error: 'Invalid backup payload.' });
      return;
    }
    const db = loadDb();
    if (Array.isArray(payload.students)) db.students = payload.students;
    if (payload.attendance && typeof payload.attendance === 'object') db.attendance = payload.attendance;
    if (Array.isArray(payload.courses)) db.courses = payload.courses;
    if (Array.isArray(payload.feeTransactions)) db.feeTransactions = payload.feeTransactions;
    if (Array.isArray(payload.inquiries)) db.inquiries = payload.inquiries;
    if (payload.examConfig && typeof payload.examConfig === 'object') db.examConfig = payload.examConfig;
    if (payload.examLocks && typeof payload.examLocks === 'object') db.examLocks = payload.examLocks;
    if (Array.isArray(payload.examResults)) db.examResults = payload.examResults;
    if (payload.visibility && typeof payload.visibility === 'object') db.visibility = payload.visibility;
    if (payload.homeCms && typeof payload.homeCms === 'object') db.homeCms = { ...db.homeCms, ...payload.homeCms };
    saveDb(db);
    res.json({ ok: true, studentsCount: db.students.length, coursesCount: db.courses.length });
  });

  app.get('/api/settings/supabase', requireAuth, requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json(db.supabaseSettings);
  });

  app.put('/api/settings/supabase', requireAuth, requireAdmin, (req, res) => {
    const url = cleanString(req.body?.url, 260);
    const anonKey = cleanString(req.body?.anonKey, 400);
    if (url) {
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:') {
          res.status(400).json({ error: 'Supabase URL must use https://' });
          return;
        }
      } catch {
        res.status(400).json({ error: 'Invalid Supabase URL format.' });
        return;
      }
    }
    const db = loadDb();
    db.supabaseSettings = { url, anonKey };
    saveDb(db);
    res.json(db.supabaseSettings);
  });

  app.get('/api/export/students-csv', requireAuth, requireTab('students'), (_req, res) => {
    const db = loadDb();
    const header = [
      'Reg No',
      'Name',
      'Father Name',
      'Course',
      'Batch',
      'Branch',
      'Phone',
      'Admission Date',
      'Total Fee',
      'Paid Fee',
      'Balance',
      'Exam Status',
      'Course Status',
      'Marks Card Status',
      'Total Marks',
      'Percentage',
      'Grade',
    ].map(csvCell).join(',');

    const rows = db.students.map((s) => {
      const totals = computeStudentTotals(s);
      return [
        s.regNo,
        s.name,
        s.fatherName,
        s.course,
        s.batch,
        s.branch,
        s.phone,
        s.admissionDate,
        s.totalFee,
        s.paidFee,
        Math.max(0, Number(s.totalFee || 0) - Number(s.paidFee || 0)),
        s.examStatus,
        s.courseStatus,
        s.marksCardStatus,
        `${totals.total}/${totals.maxTotal}`,
        `${totals.percentage}%`,
        totals.grade,
      ].map(csvCell).join(',');
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="maruthi_students_register.csv"');
    res.send([header, ...rows].join('\n'));
  });

  // Unknown API route guard
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Vite dev middleware OR production static build
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Maruthi Computer Education Center server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
