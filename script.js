import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, doc, setDoc, getDoc, updateDoc, deleteDoc, collection, getDocs, addDoc, serverTimestamp, query, where, runTransaction } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, updateEmail, sendEmailVerification, GoogleAuthProvider, signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";

const firebaseConfig = {
  apiKey: "AIzaSyCVHL6EUPDeFM4Dfk6utYiVEgSTvQ94ttU",
  authDomain: "project-9bbc4.firebaseapp.com",
  databaseURL: "https://firebaseio.com",
  projectId: "project-9bbc4",
  storageBucket: "project-9bbc4.firebasestorage.app",
  messagingSenderId: "918956314507",
  appId: "1:918956314507:web:72a23ae7672c62a9fa298e",
  measurementId: "G-TGPWTEB4BM"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
const functions = getFunctions(app);
const resetStudentPasswordFunction = httpsCallable(functions, 'adminResetStudentPassword');
const ADMIN_UID = 'Hq3ZsWAvqoYvG9ZRU0mcqjH8e8S2';
const MATERIAL_CATEGORIES = ['مستوى تمهيدي A', 'مستوى تمهيدي B', 'مستوى أول A', 'مستوى أول B', 'مستوى ثاني', 'مستوى ثالث', 'مستوى رابع A', 'مستوى رابع B', 'كوراس أول', 'كوراس ثاني', 'كوراس ثالث', 'كوراس رابع', 'كوراس خامس'];
let currentStudent = null;
let crossTapCount = 0;
let mediaRecorder = null;
let audioChunks = [];
let recordedBase64Audio = null;
let qrScanner = null;
let scanLock = false;
window.selectedGender = 'boy';

const shortName = (n) => String(n ?? '').trim().split(/\s+/).slice(0, 2).join(' ');
const safe = (value = '') => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function showMessage(id, text, error = false) {
  const el = document.getElementById(id);
  if (el) { el.textContent = text; if (error) el.style.color = 'var(--danger)'; }
}

window.showScreen = function(id) {
  document.querySelectorAll('.screen').forEach((screen) => screen.classList.remove('active'));
  document.getElementById(id)?.classList.add('active');
};
window.handleCrossTap = function() {
  crossTapCount += 1;
  clearTimeout(window.crossTapTimer);
  if (crossTapCount >= 10) {
    crossTapCount = 0;
    window.showScreen('adminScreen');
    document.getElementById('adminLoginBox').hidden = false;
    document.getElementById('adminDashboardBox').hidden = true;
  } else {
    window.crossTapTimer = setTimeout(() => { crossTapCount = 0; }, 2500);
  }
};
window.togglePassword = function(inputId, button) {
  const input = document.getElementById(inputId);
  const showing = input.type === 'password';
  input.type = showing ? 'text' : 'password';
  button.textContent = showing ? 'إخفاء' : 'إظهار';
  button.setAttribute('aria-label', showing ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
  button.setAttribute('aria-pressed', String(showing));
};
window.switchAuthTab = function(tab) {
  document.getElementById('loginBox').hidden = tab !== 'login';
  document.getElementById('regBox').hidden = tab !== 'reg';
  document.getElementById('googleRegBox').hidden = true;
  document.getElementById('tabLoginBtn').classList.toggle('active-tab', tab === 'login');
  document.getElementById('tabRegBtn').classList.toggle('active-tab', tab === 'reg');
};
window.selectGender = function(gender) {
  window.selectedGender = gender;
  document.getElementById('genderBoy').classList.toggle('selected', gender === 'boy');
  document.getElementById('genderGirl').classList.toggle('selected', gender === 'girl');
  document.getElementById('rankFieldGroup').hidden = gender === 'girl';
};

const regPhotoEl = document.getElementById('regPhoto');
regPhotoEl?.addEventListener('change', () => {
  const file = regPhotoEl.files?.[0];
  const preview = document.getElementById('regPreview');
  if (!file) { preview.style.display = 'none'; return; }
  preview.src = URL.createObjectURL(file);
  preview.style.display = 'block';
});
function compressPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        const max = 220;
        let { width, height } = image;
        if (width > height && width > max) { height *= max / width; width = max; }
        else if (height > max) { width *= max / height; height = max; }
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(image, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      image.onerror = reject;
      image.src = event.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

window.registerStudent = async function() {
  const name = document.getElementById('regName').value.trim();
  const birthdate = document.getElementById('regBirthdate').value;
  const grade = document.getElementById('regGrade').value;
  const level = document.getElementById('regLevel').value;
  const rank = window.selectedGender === 'boy' ? document.getElementById('regRank').value : 'طالبة';
  const email = document.getElementById('regEmail').value.trim().toLowerCase();
  const phone = document.getElementById('regPhone').value.trim();
  const pass = document.getElementById('regPass').value;
  const passConfirm = document.getElementById('regPassConfirm').value;
  const photoFile = regPhotoEl?.files?.[0];
  if (!name || !birthdate || !email || !phone || !pass || !photoFile || !level) return alert('من فضلك املأ كل البيانات واختر المستوى أو الخورس وصورتك الشخصية!');
  if (name.split(/\s+/).length < 3) return alert('من فضلك اكتب الاسم ثلاثيًا.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return alert('اكتب بريدًا إلكترونيًا صحيحًا لاستعادة كلمة المرور.');
  if (!/^01[0125]\d{8}$/.test(phone)) return alert('اكتب رقم موبايل مصري صحيح مكون من 11 رقم.');
  if (pass.length < 6) return alert('كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل.');
  if (pass !== passConfirm) return alert('كلمة المرور وتأكيد كلمة المرور غير متطابقتين!');
  if (!photoFile.type.startsWith('image/')) return alert('اختر ملف صورة فقط.');
 if (!document.getElementById('regConsent').checked) return alert('لازم توافق على استخدام بياناتك (أو موافقة ولي الأمر) عشان تكمل.');
 if (photoFile.size > 5 * 1024 * 1024) return alert('حجم الصورة كبير. اختر صورة أصغر من 5 ميجابايت.');
  try {
    const phoneRef = doc(db, 'students', phone);
    if ((await getDoc(phoneRef)).exists()) return alert('رقم الموبايل مسجل بالفعل.');
    const photoURL = await compressPhoto(photoFile);
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    const studentCode = `ST-${Math.floor(1000 + Math.random() * 9000)}`;
    await setDoc(phoneRef, { uid: cred.user.uid, name, email, gender: window.selectedGender, birthdate, grade, level, rank, phone, photoURL, studentCode, points: 0, approvalStatus: 'pending', createdAt: serverTimestamp() });
    await signOut(auth);
    alert('✅ تم إرسال طلبك بنجاح! انتظر موافقة الخدام قبل تسجيل الدخول.');
    window.switchAuthTab('login');
  } catch (error) { alert(`حدث خطأ أثناء التسجيل: ${error.message}`); }
};

window.signInWithGoogle = async function() {
  try {
    const result = await signInWithPopup(auth, new GoogleAuthProvider());
    const user = result.user;
    const studentSnap = await getDocs(query(collection(db, 'students'), where('uid', '==', user.uid)));
    if (!studentSnap.empty) {
      const student = studentSnap.docs[0].data();
      if (student.approvalStatus !== 'approved') {
        await signOut(auth);
        return alert(student.approvalStatus === 'rejected' ? '❌ تم رفض طلب الحساب. تواصل مع الخادم.' : '⏳ حسابك في انتظار موافقة الخدام.');
      }
      currentStudent = student;
      renderStudentCard();
      return window.showScreen('homeScreen');
    }
    document.getElementById('googleRegName').value = user.displayName || user.email || '';
    document.getElementById('googleRegEmail').value = user.email || '';
    document.getElementById('googleRegPhone').value = '';
    document.getElementById('googleRegGrade').value = '';
 document.getElementById('googleRegLevel').value = '';
    window.switchAuthTab('reg');
    document.getElementById('regBox').hidden = true;
    document.getElementById('googleRegBox').hidden = false;
  } catch (error) {
    if (error.code !== 'auth/popup-closed-by-user') alert(`تعذر تسجيل الدخول باستخدام Google: ${error.message}`);
  }
};
window.saveGoogleStudent = async function() {
  const user = auth.currentUser;
  const phone = document.getElementById('googleRegPhone').value.trim();
  const grade = document.getElementById('googleRegGrade').value;
 const level = document.getElementById('googleRegLevel').value;
  if (!user) return alert('سجّل الدخول باستخدام Google أولاً.');
  if (!/^01[0125]\d{8}$/.test(phone)) return alert('اكتب رقم موبايل مصري صحيح مكون من 11 رقم.');
  if (!grade) return alert('اختر المرحلة الدراسية.');
 if (!level) return alert('اختر المستوى أو الخورس.');
  try {
    const phoneRef = doc(db, 'students', phone);
    if ((await getDoc(phoneRef)).exists()) return alert('رقم الموبايل مسجل بالفعل.');
    await setDoc(phoneRef, { uid: user.uid, name: user.displayName || user.email || '', email: user.email || '', gender: 'unknown', birthdate: '', grade, level, rank: '—', phone, photoURL: user.photoURL || '', studentCode: `ST-${Math.floor(1000 + Math.random() * 9000)}`, points: 0, approvalStatus: 'pending', createdAt: serverTimestamp() });
    await signOut(auth);
    alert('✅ تم حفظ بياناتك وإرسال طلب التسجيل! يمكنك الدخول باستخدام Google بعد موافقة الخدام.');
    window.switchAuthTab('login');
  } catch (error) { alert(`حدث خطأ أثناء حفظ الحساب: ${error.message}`); }
};

window.resetStudentPassword = async function() {
  const phone = document.getElementById('loginPhone').value.trim();
  const msg = document.getElementById('passwordResetMsg');
  msg.textContent = '';
  if (!/^01[0125]\d{8}$/.test(phone)) { msg.textContent = 'اكتب رقم الموبايل المصري المسجل المكوّن من 11 رقم أولاً.'; return; }
  try {
    const snap = await getDoc(doc(db, 'students', phone));
    const email = snap.exists() ? snap.data().email : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'لا يوجد بريد إلكتروني صحيح مسجل لهذا الحساب. تواصل مع الخادم.'; return; }
    await sendPasswordResetEmail(auth, email);
    msg.textContent = `تم إرسال رابط استعادة كلمة المرور إلى: ${email}`;
  } catch (error) { msg.textContent = error.code === 'auth/too-many-requests' ? 'تم تقييد المحاولات مؤقتًا. حاول لاحقًا.' : 'تعذر إرسال رابط الاستعادة. تحقق من إعدادات Firebase.'; }
};
window.loginStudent = async function() {
  const phone = document.getElementById('loginPhone').value.trim();
  const pass = document.getElementById('loginPass').value;
  if (!phone || !pass) return alert('اكتب رقم الموبايل وكلمة المرور.');
  try {
    const snap = await getDoc(doc(db, 'students', phone));
    if (!snap.exists()) return alert('لا يوجد حساب مسجل بهذا الرقم.');
    const data = snap.data();
    if (!data.email) return alert('لا يوجد بريد إلكتروني محفوظ لهذا الحساب. تواصل مع الخادم.');
    await signInWithEmailAndPassword(auth, data.email, pass);
    if (data.approvalStatus !== 'approved') {
      await signOut(auth);
      return alert(data.approvalStatus === 'rejected' ? '❌ تم رفض طلب الحساب. تواصل مع الخادم.' : '⏳ حسابك في انتظار موافقة الخدام.');
    }
    currentStudent = data;
    renderStudentCard();
    window.showScreen('homeScreen');
  } catch { alert('رقم الموبايل أو كلمة المرور غير صحيحة.'); }
};
function renderStudentCard() {
  if (!currentStudent) return;
  document.getElementById('cardPhoto').src = currentStudent.photoURL || '';
  document.getElementById('cardName').textContent = currentStudent.name || '';
  document.getElementById('cardMeta').textContent = currentStudent.gender === 'boy' ? `${currentStudent.grade} • ${currentStudent.level || '—'} • الرتبة: ${currentStudent.rank}` : `${currentStudent.grade || ''} • ${currentStudent.level || '—'}`;
  document.getElementById('cardPhone').textContent = `📱 ${currentStudent.phone || ''}`;
  document.getElementById('cardCode').textContent = currentStudent.studentCode || '';
  document.getElementById('cardPoints').textContent = currentStudent.points || 0;
  const qrBox = document.getElementById('cardQrBox');
  qrBox.innerHTML = '';
  if (window.QRCode) new QRCode(qrBox, { text: currentStudent.studentCode || '', width: 90, height: 90, colorDark: '#3d0f16', colorLight: '#ffffff' });
}
window.downloadDeaconCard = async function() {
  const card = document.getElementById('deaconCardToDownload');
  const button = card.querySelector('.download-card-btn');
  const visibility = button.style.visibility;
  button.style.visibility = 'hidden';
  try {
    const canvas = await html2canvas(card, { scale: Math.min(4, Math.max(3, window.devicePixelRatio || 1)), useCORS: true, backgroundColor: null, logging: false });
    const link = document.createElement('a');
    link.download = `كارنيه-${currentStudent?.name || 'طالب'}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  } catch { alert('تعذر تحميل الصورة، يمكنك أخذ لقطة شاشة للكارنيه.'); }
  finally { button.style.visibility = visibility; }
};
window.changeStudentEmail = async function() {
  const input = document.getElementById('studentNewEmail');
  const msg = document.getElementById('studentEmailMsg');
  const email = input.value.trim().toLowerCase();
  const user = auth.currentUser;
  msg.textContent = '';
  if (!user || !currentStudent) { msg.textContent = 'سجّل الدخول إلى حسابك أولاً.'; return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'اكتب بريدًا إلكترونيًا صحيحًا.'; return; }
  if (email === (user.email || '').toLowerCase()) { msg.textContent = 'هذا البريد هو البريد الحالي بالفعل.'; return; }
  try {
    await updateEmail(user, email);
    await updateDoc(doc(db, 'students', currentStudent.phone), { email });
    currentStudent.email = email;
    await sendEmailVerification(user);
    input.value = '';
    msg.textContent = 'تم تحديث البريد وإرسال رسالة تأكيد إليه.';
  } catch (error) {
    msg.textContent = error.code === 'auth/requires-recent-login' ? 'سجّل الخروج ثم الدخول مرة أخرى وحاول تحديث البريد.' : error.code === 'auth/email-already-in-use' ? 'هذا البريد مرتبط بحساب آخر.' : `تعذر تحديث البريد: ${error.message}`;
  }
};
window.logoutStudent = async function() { aiHistory = []; const _l = document.getElementById('aiChatLog'); if (_l) _l.innerHTML = ''; currentStudent = null; await signOut(auth); window.showScreen('authScreen'); };

window.openAttendanceHistory = async function() {
  window.showScreen('attendanceScreen');
  const list = document.getElementById('studentAttendanceList');
  list.textContent = 'جاري التحميل...';
  try {
    const labels = { school: '📚 مدرسة الشمامسة', mass: '⛪ القداس', vespers: '🕯 العشية', tasbeha: '🎶 التسبحة' };
    const snap = await getDocs(collection(db, 'students', currentStudent.phone, 'attendance'));
    if (snap.empty) { list.textContent = 'لم يتم تسجيل حضور بعد.'; return; }
    list.innerHTML = '';
    snap.docs.reverse().forEach((itemDoc) => {
      const item = itemDoc.data();
      const row = document.createElement('div');
      row.style.cssText = 'padding:10px;border-bottom:1px solid #eee;display:flex;justify-content:space-between;';
      const label = document.createElement('strong'); label.textContent = labels[item.type] || item.type || '';
      const date = document.createElement('span'); date.textContent = `${item.date || ''} (+10)`;
      row.append(label, date); list.appendChild(row);
    });
  } catch (error) { list.textContent = `تعذر تحميل سجل الحضور: ${error.message}`; }
};
window.openNotifications = async function() {
  window.showScreen('notificationsScreen');
  const box = document.getElementById('studentNotificationBox');
  box.textContent = 'جاري التحميل...';
  try {
    const snap = await getDoc(doc(db, 'notifications', 'current'));
    if (!snap.exists()) { box.textContent = 'لا توجد إشعارات حالياً.'; return; }
    const data = snap.data();
    box.innerHTML = `<strong style="font-size:16px;color:var(--primary);">${safe(data.title)}</strong><p style="line-height:1.7;">${safe(data.body)}</p>`;
  } catch (error) { box.textContent = `تعذر تحميل الإشعارات: ${error.message}`; }
};
window.openWheelScreen = async function() {
  window.showScreen('wheelScreen');
  const snap = await getDocs(collection(db, 'students', currentStudent.phone, 'attendance'));
  const month = todayKey().slice(0, 7);
  const weeks = new Set();
  snap.forEach((itemDoc) => {
    const rec = itemDoc.data();
    if (rec.type === 'school' && rec.date?.startsWith(month)) weeks.add(Math.min(3, Math.floor((Number(rec.date.slice(8, 10)) - 1) / 7)));
  });
  [...document.getElementById('wheelStamps').children].forEach((stamp, index) => {
    stamp.classList.toggle('done', weeks.has(index));
    stamp.innerHTML = `أسبوع ${index + 1}<br>${weeks.has(index) ? '✓' : '—'}`;
  });
  const button = document.getElementById('spinBtn');
  const alreadySpun = currentStudent.wheelSpinMonth === month;
  button.disabled = weeks.size < 4 || alreadySpun;
  button.textContent = alreadySpun ? '🎡 استخدمت لفة هذا الشهر' : weeks.size === 4 ? '🎡 لف العجلة الآن!' : `🔒 أكمل الأختام (${weeks.size}/4)`;
};
window.spinRewardWheel = async function() {
  if (!currentStudent) return;
  const month = todayKey().slice(0, 7);
  if (currentStudent.wheelSpinMonth === month) return;
  const snap = await getDocs(collection(db, 'students', currentStudent.phone, 'attendance'));
  const weeks = new Set();
  snap.forEach((d) => { const rec = d.data(); if (rec.type === 'school' && rec.date?.startsWith(month)) weeks.add(Math.min(3, Math.floor((Number(rec.date.slice(8, 10)) - 1) / 7))); });
  if (weeks.size < 4) return alert('أكمل حضور أسابيع الشهر الأربعة أولاً.');
  const prize = [5, 10, 15, 20, 25][Math.floor(Math.random() * 5)];
  const newPoints = (Number(currentStudent.points) || 0) + prize;
  await updateDoc(doc(db, 'students', currentStudent.phone), { points: newPoints, wheelSpinMonth: month });
  currentStudent.points = newPoints; currentStudent.wheelSpinMonth = month;
  renderStudentCard();
  document.getElementById('wheelMsg').textContent = `🎉 مبروك! كسبت ${prize} نقطة إضافية!`;
  document.getElementById('spinBtn').disabled = true;
};
window.openLeaderboard = async function() {
  window.showScreen('leaderboardScreen');
  const box = document.getElementById('leaderboardContainer'); box.textContent = 'جاري تحميل الترتيب...';
  try {
    const snap = await getDocs(collection(db, 'students'));
    const students = snap.docs.map((d) => d.data()).filter((s) => s.approvalStatus === 'approved').sort((a, b) => (Number(b.points) || 0) - (Number(a.points) || 0));
    if (!students.length) { box.textContent = 'لا يوجد طلاب في القائمة بعد.'; return; }
    box.innerHTML = '';
    students.forEach((student, index) => {
      const mine = currentStudent && student.phone === currentStudent.phone;
      const row = document.createElement('div'); row.className = `leader-item ${index === 0 ? 'top-1' : ''} ${mine ? 'me' : ''}`;
      const rank = document.createElement('div'); rank.className = 'leader-rank'; rank.textContent = ['🥇', '🥈', '🥉'][index] || String(index + 1);
      const info = document.createElement('div'); info.style.flex = '1';
      info.innerHTML = `<strong>${safe(shortName(student.name))} ${mine ? '(أنت)' : ''}</strong><div style="font-size:11px;color:var(--muted);">${safe(student.grade)} • ${safe(student.rank)}</div>`;
      const points = document.createElement('strong'); points.style.color = 'var(--primary)'; points.textContent = `${Number(student.points) || 0} نقطة`;
      row.append(rank, info, points); box.appendChild(row);
    });
  } catch (error) { box.textContent = `تعذر تحميل لوحة الصدارة: ${error.message}`; }
};

window.startRecording = async function() {
  if (!document.getElementById('voiceTitleInput').value.trim()) return alert('اكتب اسم اللحن أو المزمور أولاً.');
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return showMessage('voiceStatusMsg', 'التسجيل الصوتي غير مدعوم في هذا المتصفح.', true);
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream); audioChunks = []; recordedBase64Audio = null;
    mediaRecorder.ondataavailable = (event) => { if (event.data.size) audioChunks.push(event.data); };
    mediaRecorder.onstop = () => {
      const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
      const reader = new FileReader();
      reader.onloadend = () => { recordedBase64Audio = reader.result; };
      reader.readAsDataURL(blob);
      document.getElementById('voiceAudioPreview').src = URL.createObjectURL(blob);
      document.getElementById('voiceAudioPreview').hidden = false;
      document.getElementById('btnRecSend').hidden = false;
      stream.getTracks().forEach((track) => track.stop());
    };
    mediaRecorder.start();
    document.getElementById('btnRecStart').disabled = true; document.getElementById('btnRecStop').disabled = false;
    showMessage('voiceStatusMsg', '🔴 جاري التسجيل...');
  } catch (error) { showMessage('voiceStatusMsg', `تعذر تشغيل الميكروفون: ${error.message}`, true); }
};
window.stopRecording = function() {
  if (mediaRecorder?.state === 'recording') {
    mediaRecorder.stop();
    document.getElementById('btnRecStart').disabled = false; document.getElementById('btnRecStop').disabled = true;
    showMessage('voiceStatusMsg', 'اسمع تسجيلك ثم اضغط إرسال للخادم.');
  }
};
window.sendVoiceSubmission = async function() {
  const title = document.getElementById('voiceTitleInput').value.trim();
  if (!title) return showMessage('voiceStatusMsg', 'اكتب اسم اللحن أو المزمور.', true);
  if (!recordedBase64Audio) return showMessage('voiceStatusMsg', 'انتظر تجهيز التسجيل أو سجّل صوتك أولاً.', true);
  if (recordedBase64Audio.length > 900000) return showMessage('voiceStatusMsg', 'مدة التسجيل طويلة جداً، اجعل التسجيل أقصر من دقيقة.', true);
  try {
    showMessage('voiceStatusMsg', 'جاري إرسال التسميع...');
    await addDoc(collection(db, 'voiceSubmissions'), { studentName: currentStudent.name, studentPhone: currentStudent.phone, title, audioData: recordedBase64Audio, createdAt: serverTimestamp() });
    showMessage('voiceStatusMsg', '✅ تم إرسال التسميع للخدام بنجاح!');
    document.getElementById('btnRecSend').hidden = true; recordedBase64Audio = null;
  } catch (error) { showMessage('voiceStatusMsg', `حدث خطأ أثناء الإرسال: ${error.message}`, true); }
};
window.openMaterials = async function() {
  window.showScreen('materialsScreen');
  const box = document.getElementById('materialsContainer'); box.textContent = 'جاري التحميل...';
  try {
    const snap = await getDocs(collection(db, 'studyMaterials'));
    if (snap.empty) { box.textContent = 'لا توجد مناهج مرفوعة حالياً.'; return; }
    box.innerHTML = '';
    const groups = new Map();
    snap.forEach((d) => {
      const material = d.data();
      const category = MATERIAL_CATEGORIES.includes(material.category) ? material.category : 'غير مصنف';
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category).push(material);
    });
    [...MATERIAL_CATEGORIES, 'غير مصنف'].forEach((category) => {
      const materials = groups.get(category);
      if (!materials?.length) return;
      const section = document.createElement('section');
      section.style.marginBottom = '16px';
      const heading = document.createElement('h4');
      heading.textContent = category;
      heading.style.cssText = 'margin:12px 0 4px;color:var(--primary);';
      section.appendChild(heading);
      materials.forEach((material) => {
        const row = document.createElement('div');
        row.style.cssText = 'padding:10px;border-bottom:1px solid #eee;display:flex;flex-direction:column;align-items:stretch;gap:8px;';
        const title = document.createElement('strong'); title.textContent = `${material.fileData?.startsWith('data:audio/') ? '🎵' : '📄'} ${material.title || ''}`;
        row.appendChild(title);
        if (material.fileData?.startsWith('data:audio/')) {
          const audio = document.createElement('audio'); audio.controls = true; audio.src = material.fileData; audio.style.width = '100%'; row.appendChild(audio);
        }
        const link = document.createElement('a'); link.href = material.fileData; link.download = material.fileName || 'material'; link.className = 'btn btn-gold btn-sm'; link.style.textDecoration = 'none'; link.textContent = material.fileData?.startsWith('data:audio/') ? 'تحميل الصوت' : 'تحميل';
        row.appendChild(link); section.appendChild(row);
      });
      box.appendChild(section);
    });
  } catch (error) { box.textContent = `تعذر تحميل المناهج: ${error.message}`; }
};

window.loginAdmin = async function() {
  const email = document.getElementById('adminEmail').value.trim();
  const pass = document.getElementById('adminPass').value;
  const msg = document.getElementById('adminLoginMsg'); msg.textContent = 'جاري الدخول...';
  try {
    const credential = await signInWithEmailAndPassword(auth, email, pass);
    if (credential.user.uid !== ADMIN_UID) { await signOut(auth); msg.textContent = '❌ هذا الحساب غير مخوّل للإدارة.'; return; }
    msg.textContent = ''; document.getElementById('adminLoginBox').hidden = true; document.getElementById('adminDashboardBox').hidden = false;
    window.loadAdminStudents(); window.loadAdminVoices(); window.loadAdminMaterials();
  } catch (error) {
    msg.textContent = error.code === 'auth/unauthorized-domain' ? 'هذا النطاق غير مصرح به في إعدادات Firebase Authentication.' : error.code === 'auth/too-many-requests' ? 'تم تقييد المحاولات مؤقتًا. حاول لاحقًا.' : 'تعذر الدخول: تأكد من حساب الإدارة وكلمة المرور في Firebase Authentication.';
  }
};
window.resetPasswordFree = async function(studentUid, studentName, studentEmail, studentPhone) {
  const choice = prompt(`إعادة تعيين كلمة مرور الطالب (${studentName}):\nاكتب كلمة مرور جديدة (6 أحرف على الأقل)، أو اتركها فارغة لإرسال رابط الاستعادة إلى ${studentEmail || 'البريد المسجل'}.`);
  if (choice === null) return;
  let email = studentEmail;
  if (!choice.trim()) {
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      email = prompt(`اكتب البريد الإلكتروني للطالب (${studentName}) لإرسال رابط الاستعادة:`)?.trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return alert('يرجى إدخال بريد إلكتروني صحيح.');
      if (studentPhone) await updateDoc(doc(db, 'students', studentPhone), { email });
    }
    try { await sendPasswordResetEmail(auth, email); alert(`✅ تم إرسال رابط إعادة التعيين إلى: ${email}`); }
    catch (error) { alert(`تعذر إرسال رابط الاستعادة: ${error.message}`); }
    return;
  }
  if (choice.trim().length < 6) return alert('كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل.');
  if (!studentUid) return alert('لا يوجد UID لهذا الطالب. اترك الخانة فارغة لإرسال رابط الاستعادة.');
  try {
    const result = await resetStudentPasswordFunction({ targetUid: studentUid, newPassword: choice.trim() });
    alert(result.data?.message || `✅ تم تغيير كلمة مرور الطالب (${studentName}) بنجاح!`);
  } catch (error) {
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && confirm(`تعذر التغيير المباشر (${error.code || 'خطأ'}). هل تريد إرسال رابط استعادة إلى ${email}؟`)) {
      try { await sendPasswordResetEmail(auth, email); alert(`تم إرسال رابط الاستعادة إلى ${email}`); }
      catch (fallbackError) { alert(`تعذر الإرسال: ${fallbackError.message}`); }
    } else alert(`تعذر تغيير كلمة المرور: ${error.message || 'تحقق من إعداد Cloud Function.'}`);
  }
};
window.changeStudentPassword = window.resetPasswordFree;
window.deleteStudentRegistration = async function(phone, name) {
  if (!confirm(`⚠️ هل تريد مسح تسجيل الطالب (${name}) نهائيًا؟`)) return;
  try {
    const attendance = await getDocs(collection(db, 'students', phone, 'attendance'));
    for (const item of attendance.docs) await deleteDoc(item.ref);
    await deleteDoc(doc(db, 'students', phone));
    alert(`تم مسح تسجيل (${name}) بنجاح.`); window.loadAdminStudents();
  } catch (error) { alert(`حدث خطأ أثناء المسح: ${error.message}`); }
};
window.loadAdminStudents = async function() {
  const box = document.getElementById('adminStudentsContainer'); box.textContent = 'جاري التحميل...';
  try {
    const snap = await getDocs(collection(db, 'students'));
    if (snap.empty) { box.textContent = 'لا يوجد طلاب مسجلون حتى الآن.'; return; }
    box.innerHTML = '';
    snap.forEach((d) => {
      const s = d.data(); const statusText = s.approvalStatus === 'approved' ? '✅ مقبول' : s.approvalStatus === 'rejected' ? '❌ مرفوض' : '⏳ قيد المراجعة';
      const waPhone = `2${String(s.phone || '').replace(/^0/, '')}`;
      const waMessage = encodeURIComponent(`أهلاً يا ${s.name}، تم تفعيل حسابك في مدرسة القمص برثلماوس للشمامسة! كود الحضور: ${s.studentCode}.`);
      const card = document.createElement('article'); card.className = 'card';
      card.innerHTML = `<div style="display:flex;gap:10px;align-items:center;"><img src="${safe(s.photoURL || '')}" alt="" style="width:50px;height:50px;border-radius:50%;object-fit:cover;border:1px solid var(--gold);"><div style="flex:1;"><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><strong>${safe(s.name)}</strong><button type="button" class="points-adjust-btn points-minus-btn" aria-label="خصم 5 نقاط من ${safe(s.name)}" title="خصم 5 نقاط">−</button><button type="button" class="points-adjust-btn points-plus-btn" aria-label="إضافة 5 نقاط إلى ${safe(s.name)}" title="إضافة 5 نقاط">+</button><span style="font-size:11px;">${safe(s.studentCode)}</span></div><div style="font-size:11px;color:var(--muted);">${safe(s.phone)} • ${safe(s.grade)} • ${safe(s.level || '—')} • ${safe(s.rank)} • النقاط: ${Number(s.points) || 0}</div><div style="font-size:11px;font-weight:bold;">${statusText}</div></div></div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">${s.approvalStatus !== 'approved' ? `<button type="button" class="btn btn-gold btn-sm approve-btn">قبول ✓</button>` : ''}${s.approvalStatus !== 'rejected' ? `<button type="button" class="btn btn-danger btn-sm reject-btn">رفض ✕</button>` : ''}${s.approvalStatus === 'approved' ? `<a href="https://wa.me/${waPhone}?text=${waMessage}" target="_blank" rel="noopener" class="btn-wa">📲 إرسال واتساب</a>` : ''}<button type="button" class="btn btn-danger btn-sm delete-reg-btn">🗑️ مسح تسجيل</button><button type="button" class="reset-password-btn">🔄 تعيين باسورد جديد</button></div>`;
      card.querySelector('.points-minus-btn')?.addEventListener('click', () => window.adjustStudentPoints(s.phone, -5, s.name));
      card.querySelector('.points-plus-btn')?.addEventListener('click', () => window.adjustStudentPoints(s.phone, 5, s.name));
      card.querySelector('.approve-btn')?.addEventListener('click', () => window.setStudentStatus(s.phone, 'approved'));
      card.querySelector('.reject-btn')?.addEventListener('click', () => window.setStudentStatus(s.phone, 'rejected'));
      card.querySelector('.delete-reg-btn')?.addEventListener('click', () => window.deleteStudentRegistration(s.phone, s.name));
      card.querySelector('.reset-password-btn')?.addEventListener('click', () => window.resetPasswordFree(s.uid, s.name, s.email, s.phone));
      box.appendChild(card);
    });
  } catch (error) { box.textContent = `تعذر تحميل الطلاب: ${error.message}`; }
};
window.setStudentStatus = async function(phone, status) {
  await updateDoc(doc(db, 'students', phone), { approvalStatus: status });
  window.loadAdminStudents();
};
window.adjustStudentPoints = async function(phone, change, name) {
  try {
    const studentRef = doc(db, 'students', phone);
    await runTransaction(db, async (transaction) => {
      const studentSnap = await transaction.get(studentRef);
      if (!studentSnap.exists()) throw new Error('حساب الطالب غير موجود.');
      const currentPoints = Number(studentSnap.data().points) || 0;
      const newPoints = Math.max(0, currentPoints + change);
      if (newPoints === currentPoints) return;
      transaction.update(studentRef, { points: newPoints });
    });
    window.loadAdminStudents();
  } catch (error) {
    alert(`تعذر تعديل نقاط ${name}: ${error.message}`);
  }
};

window.openQrCamera = async function() {
  if (!window.Html5Qrcode) return showMessage('scanFeedback', 'مكتبة قراءة QR غير متاحة.', true);
  document.getElementById('btnOpenCam').hidden = true; document.getElementById('btnCloseCam').hidden = false;
  try {
    qrScanner = new Html5Qrcode('qrCamReader');
    await qrScanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 210, height: 210 } }, async (text) => {
      if (scanLock) return; scanLock = true;
      await recordQrAttendance(text.trim());
      setTimeout(() => { scanLock = false; }, 2500);
    });
  } catch (error) {
    showMessage('scanFeedback', `تعذر فتح الكاميرا: ${error.message}`, true);
    document.getElementById('btnOpenCam').hidden = false; document.getElementById('btnCloseCam').hidden = true;
  }
};
window.closeQrCamera = async function() {
  if (qrScanner) { try { if (qrScanner.isScanning) await qrScanner.stop(); qrScanner.clear(); } catch {} qrScanner = null; }
  document.getElementById('btnOpenCam').hidden = false; document.getElementById('btnCloseCam').hidden = true;
};
window.manualCheckIn = async function() {
  const input = document.getElementById('manualCodeInput'); const code = input.value.trim().toUpperCase();
  if (code) { await recordQrAttendance(code); input.value = ''; }
};
async function recordQrAttendance(scannedCode) {
  const feedback = document.getElementById('scanFeedback');
  const type = document.getElementById('scanActivitySelect').value;
  const labels = { school: 'مدرسة الشمامسة', mass: 'القداس', vespers: 'العشية', tasbeha: 'التسبحة' };
  const date = todayKey();
  feedback.style.display = 'block'; feedback.textContent = 'جاري التحقق...';
  try {
    const snap = await getDocs(collection(db, 'students'));
    const found = snap.docs.find((d) => (d.data().studentCode || '').toUpperCase() === scannedCode.toUpperCase());
    if (!found) { feedback.textContent = `❌ الكود غير موجود (${scannedCode})`; return; }
    const student = found.data();
    if (student.approvalStatus !== 'approved') { feedback.textContent = '❌ حساب الطالب غير معتمد.'; return; }
    const attendanceRef = doc(db, 'students', student.phone, 'attendance', `${date}_${type}`);
    if ((await getDoc(attendanceRef)).exists()) { feedback.textContent = `⚠️ ${safe(student.name)} مسجل حضور ${labels[type]} اليوم بالفعل!`; return; }
    const newPoints = (Number(student.points) || 0) + 10;
    await setDoc(attendanceRef, { date, type, createdAt: serverTimestamp() });
    await updateDoc(doc(db, 'students', student.phone), { points: newPoints });
    feedback.textContent = `✅ تم تسجيل: ${student.name} (+10 نقاط) | الرصيد: ${newPoints}`;
    window.loadAdminStudents();
  } catch (error) { feedback.textContent = `تعذر تسجيل الحضور: ${error.message}`; }
};
window.loadAdminVoices = async function() {
  const box = document.getElementById('adminVoicesContainer'); box.textContent = 'جاري التحميل...';
  try {
    const snap = await getDocs(collection(db, 'voiceSubmissions'));
    if (snap.empty) { box.textContent = 'لا توجد تسميعات مرسلة بعد.'; return; }
    box.innerHTML = '';
    snap.forEach((d) => {
      const voice = d.data(); const item = document.createElement('article'); item.className = 'card';
      item.innerHTML = `<strong>${safe(voice.studentName)}</strong><p>${safe(voice.title)}</p><audio controls src="${safe(voice.audioData)}" style="width:100%"></audio><button type="button" class="btn btn-danger btn-sm">🗑️ حذف التسجيل</button>`;
      item.querySelector('button').addEventListener('click', () => window.deleteVoiceSubmission(d.id, voice.studentName, voice.title)); box.appendChild(item);
    });
  } catch (error) { box.textContent = `تعذر تحميل التسميعات: ${error.message}`; }
};
window.deleteVoiceSubmission = async function(id, studentName, title) {
  if (!confirm(`هل تريد حذف تسجيل (${title}) الخاص بالطالب (${studentName})؟`)) return;
  try { await deleteDoc(doc(db, 'voiceSubmissions', id)); window.loadAdminVoices(); }
  catch (error) { alert(`حدث خطأ أثناء الحذف: ${error.message}`); }
};
window.loadAdminMaterials = async function() {
  const box = document.getElementById('adminMaterialsContainer'); if (!box) return;
  box.textContent = 'جاري التحميل...';
  try {
    const snap = await getDocs(collection(db, 'studyMaterials'));
    if (snap.empty) { box.textContent = 'لا توجد ملفات مرفوعة حالياً.'; return; }
    box.innerHTML = '';
    snap.forEach((d) => {
      const material = d.data();
      const fileData = typeof material.fileData === 'string' ? material.fileData : '';
      const isAudio = fileData.startsWith('data:audio/');
      const row = document.createElement('div');
      row.style.cssText = 'border-bottom:1px solid #eee;padding:10px 0;display:flex;flex-direction:column;gap:8px;';
      const title = document.createElement('strong');
      title.textContent = `${isAudio ? '🎵' : '📄'} ${material.title || ''} — ${material.category || 'غير مصنف'}`;
      row.appendChild(title);

      if (isAudio) {
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.preload = 'metadata';
        audio.src = fileData;
        audio.style.width = '100%';
        row.appendChild(audio);
      }

      if (fileData) {
        const link = document.createElement('a');
        link.href = fileData;
        link.download = material.fileName || 'material';
        link.textContent = isAudio ? 'تحميل الملف الصوتي' : 'تحميل الملف';
        link.style.cssText = 'font-size:12px;';
        row.appendChild(link);
      }

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-danger btn-sm';
      button.textContent = '🗑️ حذف الملف';
      button.addEventListener('click', () => window.deletePdfMaterial(d.id, material.title));
      row.appendChild(button);
      box.appendChild(row);
    });
  } catch (error) { box.textContent = `تعذر تحميل الملفات: ${error.message}`; }
};
window.deletePdfMaterial = async function(id, title) {
  if (!confirm(`هل تريد حذف ملف (${title}) نهائيًا؟`)) return;
  try { await deleteDoc(doc(db, 'studyMaterials', id)); window.loadAdminMaterials(); }
  catch (error) { alert(`حدث خطأ أثناء حذف الملف: ${error.message}`); }
};
window.uploadPdfMaterial = async function() {
  const title = document.getElementById('pdfTitleInput').value.trim();
  const category = document.getElementById('materialCategorySelect').value;
  const input = document.getElementById('pdfFileInput'); const file = input.files?.[0];
  const msg = document.getElementById('pdfUploadMsg');
  if (!title || !file) return showMessage('pdfUploadMsg', 'اكتب العنوان واختر الملف.', true);
  if (!(file.type === 'application/pdf' || file.type.startsWith('image/') || file.type.startsWith('audio/'))) return showMessage('pdfUploadMsg', 'اختر ملف PDF أو صورة أو ملفًا صوتيًا.', true);
  if (file.size > 700 * 1024) return showMessage('pdfUploadMsg', 'حجم الملف كبير؛ الحد الأقصى 700 كيلوبايت.', true);
  msg.textContent = 'جاري الرفع...';
  try {
    const fileData = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); });
    await addDoc(collection(db, 'studyMaterials'), { title, category, fileName: file.name, fileData, createdAt: serverTimestamp() });
    msg.textContent = '✅ تم رفع الملف بنجاح!'; document.getElementById('pdfTitleInput').value = ''; input.value = ''; window.loadAdminMaterials();
  } catch (error) { msg.textContent = `تعذر رفع الملف: ${error.message}`; }
};
window.sendAdminNotification = async function() {
  const title = document.getElementById('notifTitleInput').value.trim();
  const body = document.getElementById('notifBodyInput').value.trim();
  if (!title || !body) return showMessage('notifSendMsg', 'اكتب عنوان الإشعار ونص الرسالة.', true);
  try {
    await setDoc(doc(db, 'notifications', 'current'), { title, body, updatedAt: serverTimestamp() });
    document.getElementById('notifTitleInput').value = ''; document.getElementById('notifBodyInput').value = '';
    showMessage('notifSendMsg', '✅ تم نشر الإشعار لجميع الطلاب!');
  } catch (error) { showMessage('notifSendMsg', `تعذر نشر الإشعار: ${error.message}`, true); }
};


// ===== المساعد الذكي =====
let aiHistory = [];
function aiBubble(text, mine) {
  const log = document.getElementById('aiChatLog');
  const d = document.createElement('div');
  d.textContent = text;
  d.style.cssText = `padding:9px 12px; border-radius:12px; margin:6px 0; font-size:13px; line-height:1.7; white-space:pre-wrap; ${mine ? 'background:var(--gold-light);' : 'background:var(--primary-soft);'}`;
  log.appendChild(d);
  log.scrollTop = log.scrollHeight;
}
window.openAssistant = function() {
  window.showScreen('assistantScreen');
  if (!document.getElementById('aiChatLog').children.length)
    aiBubble('أهلاً بيك! أنا مساعد المدرسة. اسألني عن الألحان أو المزامير أو المذاكرة 🙂', false);
};
window.sendAiMessage = async function() {
  const input = document.getElementById('aiInput');
  const status = document.getElementById('aiStatus');
  const btn = document.getElementById('aiSendBtn');
  const message = input.value.trim();
  if (!message || !auth.currentUser) return;
  input.value = ''; btn.disabled = true; status.textContent = 'بفكر...';
  aiBubble(message, true);
  try {
    const token = await auth.currentUser.getIdToken();
    const r = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ message, history: aiHistory })
    });
    const data = await r.json();
    if (!r.ok) { status.textContent = data.error || 'حصلت مشكلة.'; return; }
    aiBubble(data.reply, false);
    aiHistory.push({ role: 'user', content: message }, { role: 'assistant', content: data.reply });
    aiHistory = aiHistory.slice(-6);
    status.textContent = '';
  } catch { status.textContent = 'تعذر الاتصال، تأكد من النت.'; }
  finally { btn.disabled = false; }
};
