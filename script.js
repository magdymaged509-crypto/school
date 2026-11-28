import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, doc, setDoc, getDoc, updateDoc, deleteDoc, collection, getDocs, addDoc, serverTimestamp, runTransaction, query, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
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
let currentStudent = null;
window.selectedGender = 'boy';

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}


function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
const digits = v => String(v ?? '').replace(/\D/g, '');
const shortName = n => String(n ?? '').trim().split(/\s+/).slice(0, 2).join(' ');

window.showScreen = function(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(id);
  if (target) target.classList.add('active');
};

let crossTapCount = 0;
window.handleCrossTap = function() {
  crossTapCount += 1;
  if (crossTapCount >= 10) {
    crossTapCount = 0;
    alert('تم فتح لوحة الخدام');
    window.showScreen('adminScreen');
  }
};

window.togglePassword = function(inputId, button) {
  const input = document.getElementById(inputId);
  const showPassword = input.type === 'password';
  input.type = showPassword ? 'text' : 'password';
  button.textContent = showPassword ? 'إخفاء' : 'إظهار';
  button.setAttribute('aria-label', showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
  button.setAttribute('aria-pressed', String(showPassword));
};

window.switchAuthTab = function(tab) {
  document.getElementById('loginBox').hidden = tab !== 'login';
  document.getElementById('regBox').hidden = tab !== 'reg';
  document.getElementById('googleRegBox').hidden = true;
  document.getElementById('tabLoginBtn').className = tab === 'login' ? 'active-tab' : '';
  document.getElementById('tabRegBtn').className = tab === 'reg' ? 'active-tab' : '';
};

window.selectGender = function(gender) {
  window.selectedGender = gender;
  document.getElementById('genderBoy').classList.toggle('selected', gender === 'boy');
  document.getElementById('genderGirl').classList.toggle('selected', gender === 'girl');
  const rankGroup = document.getElementById('rankFieldGroup');
  if (rankGroup) rankGroup.hidden = (gender === 'girl');
};

// معاينة الصورة الشخصية
const regPhotoEl = document.getElementById('regPhoto');
if (regPhotoEl) {
  regPhotoEl.addEventListener('change', () => {
    const file = regPhotoEl.files ? regPhotoEl.files[0] : null;
    const prev = document.getElementById('regPreview');
    if (file) {
      prev.src = URL.createObjectURL(file);
      prev.style.display = 'block';
    }
  });
}

function compressPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const max = 220;
        let w = img.width, h = img.height;
        if (w > h && w > max) { h *= max / w; w = max; }
        else if (h > max) { w *= max / h; h = max; }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// 1. إنشاء حساب جديد
window.registerStudent = async function() {
  const name = document.getElementById('regName').value.trim();
  const birthdate = document.getElementById('regBirthdate').value;
  const grade = document.getElementById('regGrade').value;
  const rank = window.selectedGender === 'boy' ? document.getElementById('regRank').value : 'طالبة';
  const email = document.getElementById('regEmail').value.trim().toLowerCase();
  const phone = document.getElementById('regPhone').value.trim();
  const pass = document.getElementById('regPass').value.trim();
  const passConfirm = document.getElementById('regPassConfirm').value.trim();
  const photoFile = regPhotoEl.files ? regPhotoEl.files[0] : null;

  if (!document.getElementById('regConsent').checked) {
    return alert("لازم توافق على استخدام بياناتك (أو موافقة ولي الأمر) عشان تكمل.");
  }
  if (photoFile && !photoFile.type.startsWith('image/')) {
    return alert("اختار ملف صورة فقط.");
  }
  if (!name || !birthdate || !email || !phone || !pass || !photoFile) {
    return alert("من فضلك املأ كل البيانات واختر صورتك الشخصية!");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return alert("اكتب بريدًا إلكترونيًا صحيحًا لاستعادة كلمة المرور.");
  }
  if (!/^01[0125]\d{8}$/.test(phone)) {
    return alert("اكتب رقم موبايل مصري صحيح مكون من 11 رقم.");
  }
  if (pass.length < 6) {
    return alert("كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل.");
  }
  if (pass !== passConfirm) {
    return alert("كلمة المرور وتأكيد كلمة المرور غير متطابقتين!");
  }

  try {
    const photoURL = await compressPhoto(photoFile);
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    const uid = cred.user.uid;

    const studentCode = 'ST-' + Math.floor(1000 + Math.random() * 9000);

    await setDoc(doc(db, 'students', phone), {
      uid,
      name,
      email,
      gender: window.selectedGender,
      birthdate,
      grade,
      rank,
      phone,
      photoURL,
      studentCode,
      points: 0,
      approvalStatus: 'pending',
      createdAt: serverTimestamp()
    });

    alert("✅ تم إرسال طلبك بنجاح! استنى الخادم بتاعك يقبل حسابك وبعدين تقدر تسجل دخول عادي.");
    await signOut(auth);
    window.switchAuthTab('login');
  } catch (error) {
    alert("حدث خطأ أثناء التسجيل: " + error.message);
  }
};

// تسجيل الدخول أو إنشاء حساب الطالب باستخدام Google
window.signInWithGoogle = async function() {
  const provider = new GoogleAuthProvider();
  try {
    const result = await signInWithPopup(auth, provider);
    const user = result.user;
    const studentQuery = query(collection(db, 'students'), where('uid', '==', user.uid));
    const studentSnap = await getDocs(studentQuery);

    if (!studentSnap.empty) {
      const student = studentSnap.docs[0].data();
      if (student.approvalStatus === 'pending') {
        await signOut(auth);
        return alert('⏳ حسابك لسه في انتظار موافقة الخادم بتاعك.');
      }
      if (student.approvalStatus === 'rejected') {
        await signOut(auth);
        return alert('❌ تم رفض طلب الحساب. تواصل مع خادمك.');
      }
      currentStudent = student;
      renderStudentCard();
      window.showScreen('homeScreen');
      return;
    }

    document.getElementById('googleRegName').value = user.displayName || user.email || '';
    document.getElementById('googleRegEmail').value = user.email || '';
    document.getElementById('googleRegPhone').value = '';
    document.getElementById('googleRegGrade').value = '';
    window.switchAuthTab('reg');
    document.getElementById('regBox').hidden = true;
    document.getElementById('googleRegBox').hidden = false;
  } catch (error) {
    if (error.code !== 'auth/popup-closed-by-user') {
      alert('تعذر تسجيل الدخول باستخدام Google: ' + error.message);
    }
  }
};

window.saveGoogleStudent = async function() {
  const user = auth.currentUser;
  const phone = document.getElementById('googleRegPhone').value.trim();
  const grade = document.getElementById('googleRegGrade').value;
  const name = user?.displayName || user?.email || '';

  if (!user) return alert('سجّل الدخول باستخدام Google أولاً.');
  if (!/^01[0125]\d{8}$/.test(phone)) {
    return alert('اكتب رقم موبايل مصري صحيح مكون من 11 رقم.');
  }
  if (!grade) return alert('اختر المرحلة الدراسية.');

  try {
    const phoneRef = doc(db, 'students', phone);
    const existingPhone = await getDoc(phoneRef);
    if (existingPhone.exists()) {
      return alert('رقم الموبايل مسجل بالفعل. استخدم رقمًا آخر أو تواصل مع الخادم.');
    }

    const studentCode = 'ST-' + Math.floor(1000 + Math.random() * 9000);
    await setDoc(phoneRef, {
      uid: user.uid,
      name,
      email: user.email || '',
      gender: 'unknown',
      birthdate: '',
      grade,
      rank: '—',
      phone,
      photoURL: user.photoURL || '',
      studentCode,
      points: 0,
      approvalStatus: 'pending',
      createdAt: serverTimestamp()
    });

    await signOut(auth);
    alert('✅ تم حفظ بياناتك وإرسال طلب التسجيل! تقدر تدخل باستخدام Google بعد موافقة الخادم.');
    window.switchAuthTab('login');
  } catch (error) {
    alert('حدث خطأ أثناء حفظ الحساب: ' + error.message);
  }
};

// 2. تسجيل دخول الطالب
window.resetStudentPassword = async function() {
  const phone = document.getElementById('loginPhone').value.trim();
  const msg = document.getElementById('passwordResetMsg');
  msg.textContent = '';

  if (!/^01[0125]\d{8}$/.test(phone)) {
    msg.textContent = 'اكتب رقم الموبايل المصري المسجل المكوّن من 11 رقم أولاً.';
    return;
  }

  try {
    const studentSnap = await getDoc(doc(db, 'students', phone));
    const email = studentSnap.exists() ? studentSnap.data().email : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      msg.textContent = 'لا يوجد بريد إلكتروني حقيقي مسجل لهذا الحساب. تواصل مع الخادم لتحديث بياناتك.';
      return;
    }
    await sendPasswordResetEmail(auth, email);
    msg.textContent = `تم إرسال رابط استعادة كلمة المرور إلى البريد المسجل: ${email}`;
  } catch (error) {
    msg.textContent = error.code === 'auth/too-many-requests'
      ? 'تم تقييد المحاولات مؤقتًا. حاول مرة أخرى لاحقًا.'
      : 'تعذر إرسال رابط الاستعادة. تواصل مع الخادم لمساعدتك في إعادة تعيين كلمة المرور.';
  }
};

window.loginStudent = async function() {
  const phone = document.getElementById('loginPhone').value.trim();
  const pass = document.getElementById('loginPass').value.trim();

  if (!phone || !pass) return alert("اكتب رقم الموبايل وكلمة المرور.");

  try {
    const snap = await getDoc(doc(db, 'students', phone));
    if (!snap.exists()) return alert("لا يوجد حساب مسجل بهذا الرقم.");

    const data = snap.data();
    if (!data.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      return alert('لا يوجد بريد إلكتروني حقيقي محفوظ لهذا الحساب. تواصل مع الخادم لتحديثه.');
    }
    await signInWithEmailAndPassword(auth, data.email, pass);
    if (data.approvalStatus === 'pending') {
      await signOut(auth);
      return alert("⏳ حسابك لسه في انتظار موافقة الخادم بتاعك.");
    }
    if (data.approvalStatus === 'rejected') {
      await signOut(auth);
      return alert("❌ تم رفض طلب الحساب. تواصل مع خادمك.");
    }

    currentStudent = data;
    renderStudentCard();
    window.showScreen('homeScreen');
  } catch (error) {
    alert("رقم الموبايل أو كلمة المرور غير صحيحة.");
  }
};

function renderStudentCard() {
  if (!currentStudent) return;
  document.getElementById('cardPhoto').src = currentStudent.photoURL || '';
  document.getElementById('cardName').textContent = currentStudent.name;
  document.getElementById('cardMeta').textContent = currentStudent.gender === 'boy'
    ? `${currentStudent.grade} • الرتبة: ${currentStudent.rank}`
    : `${currentStudent.grade}`;
  document.getElementById('cardPhone').textContent = `📱 ${currentStudent.phone}`;
  document.getElementById('cardCode').textContent = currentStudent.studentCode;
  document.getElementById('cardPoints').textContent = currentStudent.points || 0;

  const qrBox = document.getElementById('cardQrBox');
  qrBox.innerHTML = '';
  new QRCode(qrBox, {
    text: currentStudent.studentCode,
    width: 90,
    height: 90,
    colorDark: "#3d0f16",
    colorLight: "#ffffff"
  });
}

// تحميل الكارنيه كصورة على الموبايل
window.downloadDeaconCard = async function() {
  const cardEl = document.getElementById('deaconCardToDownload');
  const dlBtn = cardEl.querySelector('.download-card-btn');
  const previousVisibility = dlBtn.style.visibility;
  dlBtn.style.visibility = 'hidden';
  try {
    const scale = Math.min(4, Math.max(3, window.devicePixelRatio || 1));
    const canvas = await html2canvas(cardEl, {
      scale,
      useCORS: true,
      backgroundColor: null,
      logging: false
    });
    const link = document.createElement('a');
    link.download = `كارنيه-${currentStudent.name}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  } catch (e) {
    alert("تعذر تحميل الصورة، يمكنك أخذ لقطة شاشة (Screenshot) للكارنيه.");
  } finally {
    dlBtn.style.visibility = previousVisibility;
  }
};

window.changeStudentEmail = async function() {
  const input = document.getElementById('studentNewEmail');
  const msg = document.getElementById('studentEmailMsg');
  const newEmail = input.value.trim().toLowerCase();
  const user = auth.currentUser;
  msg.textContent = '';

  if (!user || !currentStudent) {
    msg.textContent = 'سجّل الدخول إلى حسابك أولاً.';
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
    msg.textContent = 'اكتب بريدًا إلكترونيًا صحيحًا.';
    return;
  }
  if (newEmail === (user.email || '').toLowerCase()) {
    msg.textContent = 'هذا البريد هو البريد الحالي بالفعل.';
    return;
  }

  msg.textContent = 'جاري تحديث البريد...';
  try {
    await updateEmail(user, newEmail);
    await updateDoc(doc(db, 'students', currentStudent.phone), { email: newEmail });
    currentStudent.email = newEmail;
    await sendEmailVerification(user);
    input.value = '';
    msg.textContent = 'تم تحديث البريد وإرسال رسالة تأكيد إليه. راجع صندوق الوارد أو الرسائل غير المرغوب فيها.';
  } catch (error) {
    if (error.code === 'auth/requires-recent-login') {
      msg.textContent = 'لأسباب أمنية، سجّل الخروج ثم الدخول مرة أخرى وحاول تحديث البريد.';
    } else if (error.code === 'auth/email-already-in-use') {
      msg.textContent = 'هذا البريد مرتبط بحساب آخر. استخدم بريدًا مختلفًا.';
    } else if (error.code === 'auth/invalid-email') {
      msg.textContent = 'صيغة البريد الإلكتروني غير صحيحة.';
    } else {
      msg.textContent = `تعذر تحديث البريد: ${error.message}`;
    }
  }
};

window.logoutStudent = async function() {
  aiHistory = []; document.getElementById("aiChatLog").innerHTML = "";
  currentStudent = null;
  await signOut(auth);
  window.showScreen('authScreen');
};

// 3. سجل الحضور للطالب
window.openAttendanceHistory = async function() {
  window.showScreen('attendanceScreen');
  const list = document.getElementById('studentAttendanceList');
  list.textContent = 'جاري التحميل...';
  const labels = { school: '📚 مدرسة الشمامسة', mass: '⛪ القداس', vespers: '🕯 العشية', tasbeha: '🎶 التسبحة' };
  const snap = await getDocs(collection(db, 'students', currentStudent.phone, 'attendance'));
  if (snap.empty) {
    list.innerHTML = '<p style="text-align:center; color:var(--muted);">لم يتم تسجيل حضور بعد.</p>';
    return;
  }
  list.innerHTML = '';
  snap.docs.reverse().forEach(d => {
    const item = d.data();
    const div = document.createElement('div');
    div.style.cssText = 'padding:10px; border-bottom:1px solid #eee; display:flex; justify-content:space-between;';
    div.innerHTML = `<strong>${esc(labels[item.type] || item.type)}</strong><span>${esc(item.date)} (+10)</span>`;
    list.appendChild(div);
  });
};

// 4. الإشعارات
window.openNotifications = async function() {
  window.showScreen('notificationsScreen');
  const box = document.getElementById('studentNotificationBox');
  const snap = await getDoc(doc(db, 'notifications', 'current'));
  if (!snap.exists()) {
    box.textContent = 'لا توجد إشعارات حالياً.';
    return;
  }
  const data = snap.data();
  box.innerHTML = `<strong style="font-size:16px; color:var(--primary);">${esc(data.title)}</strong><p style="line-height:1.7;">${esc(data.body)}</p>`;
};

// 5. عجلة الحظ
window.openWheelScreen = async function() {
  window.showScreen('wheelScreen');
  const snap = await getDocs(collection(db, 'students', currentStudent.phone, 'attendance'));
  const month = todayKey().slice(0, 7);
  const weeks = new Set();
  snap.forEach(d => {
    const rec = d.data();
    if (rec.type === 'school' && rec.date?.startsWith(month)) {
      const day = Number(rec.date.slice(8, 10));
      weeks.add(Math.min(3, Math.floor((day - 1) / 7)));
    }
  });
  const stamps = document.getElementById('wheelStamps').children;
  for (let i = 0; i < 4; i++) {
    stamps[i].classList.toggle('done', weeks.has(i));
    stamps[i].innerHTML = `أسبوع ${i + 1}<br>${weeks.has(i) ? '✓' : '—'}`;
  }
  const btn = document.getElementById('spinBtn');
  const alreadySpun = currentStudent.wheelSpinMonth === month;
  btn.disabled = weeks.size < 4 || alreadySpun;
  btn.textContent = alreadySpun ? '🎡 استخدمت لفة هذا الشهر' : weeks.size === 4 ? '🎡 لف العجلة الآن!' : `🔒 أكمل الأختام (${weeks.size}/4)`;
};

window.spinRewardWheel = async function() {
  const prizes = [5, 10, 15, 20, 25];
  const won = prizes[Math.floor(Math.random() * prizes.length)];
  const month = todayKey().slice(0, 7);
  const newPts = (Number(currentStudent.points) || 0) + won;
  await updateDoc(doc(db, 'students', currentStudent.phone), {
    points: newPts,
    wheelSpinMonth: month
  });
  currentStudent.points = newPts;
  currentStudent.wheelSpinMonth = month;
  renderStudentCard();
  document.getElementById('wheelMsg').textContent = `🎉 مبروك! كسبت ${won} نقطة إضافية!`;
  document.getElementById('spinBtn').disabled = true;
};

// 6. لوحة الصدارة (تعرض سكور جميع الطلاب المقبولين للتنافس)
window.openLeaderboard = async function() {
  window.showScreen('leaderboardScreen');
  const box = document.getElementById('leaderboardContainer');
  box.textContent = 'جاري تحميل الترتيب...';
  const snap = await getDocs(collection(db, 'students'));
  const students = snap.docs
    .map(d => d.data())
    .filter(s => s.approvalStatus === 'approved')
    .sort((a, b) => (Number(b.points) || 0) - (Number(a.points) || 0));

  if (!students.length) {
    box.textContent = 'لا يوجد طلاب في القائمة بعد.';
    return;
  }

  box.innerHTML = '';
  students.forEach((s, idx) => {
    const isMe = currentStudent && s.phone === currentStudent.phone;
    const div = document.createElement('div');
    div.className = `leader-item ${idx === 0 ? 'top-1' : ''} ${isMe ? 'me' : ''}`;
    const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : (idx + 1);
    div.innerHTML = `
      <div class="leader-rank">${medal}</div>
      <div style="flex:1;">
        <strong>${esc(shortName(s.name))} ${isMe ? '(أنت)' : ''}</strong>
        <div style="font-size:11px; color:var(--muted);">${esc(s.grade)} • ${esc(s.rank)}</div>
      </div>
      <strong style="color:var(--primary); font-size:14px;">${s.points || 0} نقطة</strong>
    `;
    box.appendChild(div);
  });
};

// 7. التسميع الصوتي (فويس يتبعت لصفحة الأدمن)
let mediaRecorder = null;
let audioChunks = [];
let recordedBase64Audio = null;

window.startRecording = async function() {
  const title = document.getElementById('voiceTitleInput').value.trim();
  if (!title) return alert("اكتب اسم اللحن أو المزمور أولاً.");
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    audioChunks = [];
    mediaRecorder.ondataavailable = e => { if (e.data.size > 0) audioChunks.push(e.data); };
    mediaRecorder.onstop = () => {
      const blob = new Blob(audioChunks, { type: 'audio/webm' });
      const reader = new FileReader();
      reader.onloadend = () => { recordedBase64Audio = reader.result; };
      reader.readAsDataURL(blob);
      const preview = document.getElementById('voiceAudioPreview');
      preview.src = URL.createObjectURL(blob);
      preview.hidden = false;
      document.getElementById('btnRecSend').hidden = false;
      stream.getTracks().forEach(t => t.stop());
    };
    mediaRecorder.start();
    document.getElementById('btnRecStart').disabled = true;
    document.getElementById('btnRecStop').disabled = false;
    document.getElementById('voiceStatusMsg').textContent = '🔴 جاري التسجيل...';
  } catch (err) {
    alert("تعذر تشغيل الميكروفون: " + err.message);
  }
};

window.stopRecording = function() {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
    document.getElementById('btnRecStart').disabled = false;
    document.getElementById('btnRecStop').disabled = true;
    document.getElementById('voiceStatusMsg').textContent = 'اسمع تسجيلك ثم اضغط إرسال للخادم.';
  }
};

window.sendVoiceSubmission = async function() {
  const title = document.getElementById('voiceTitleInput').value.trim();
  if (!recordedBase64Audio) return alert("سجّل صوتك أولاً.");
  if (recordedBase64Audio.length > 900000) {
    return alert("مدة التسجيل طويلة جداً، اجعل التسجيل أقل من دقيقة.");
  }
  const msg = document.getElementById('voiceStatusMsg');
  msg.textContent = 'جاري إرسال التسميع...';
  try {
    await addDoc(collection(db, 'voiceSubmissions'), {
      studentName: currentStudent.name,
      studentPhone: currentStudent.phone,
      title,
      audioData: recordedBase64Audio,
      createdAt: serverTimestamp()
    });
    msg.textContent = '✅ تم إرسال التسميع للخادم بنجاح!';
    document.getElementById('btnRecSend').hidden = true;
    recordedBase64Audio = null;
  } catch (e) {
    msg.textContent = 'حدث خطأ أثناء الإرسال: ' + e.message;
  }
};

// 8. المناهج PDF
window.openMaterials = async function() {
  window.showScreen('materialsScreen');
  const box = document.getElementById('materialsContainer');
  box.textContent = 'جاري التحميل...';
  const snap = await getDocs(collection(db, 'studyMaterials'));
  if (snap.empty) {
    box.textContent = 'لا توجد مناهج مرفوعة حالياً.';
    return;
  }
  box.innerHTML = '';
  snap.forEach(d => {
    const m = d.data();
    const div = document.createElement('div');
    div.style.cssText = 'padding:10px; border-bottom:1px solid #eee; display:flex; justify-content:space-between; align-items:center;';
    div.innerHTML = `<strong>📄 ${esc(m.title)}</strong><a href="${esc(m.fileData)}" download="${esc(m.fileName || 'manhag.pdf')}" class="btn btn-gold btn-sm" style="text-decoration:none;">تحميل</a>`;
    box.appendChild(div);
  });
};

// ==========================================
// 9. لوحة تحكم الخدام (Admin)
// ==========================================
window.loginAdmin = async function() {
  const email = document.getElementById('adminEmail').value.trim();
  const pass = document.getElementById('adminPass').value;
  const msg = document.getElementById('adminLoginMsg');
  msg.textContent = 'جاري الدخول...';
  try {
    const cred = await signInWithEmailAndPassword(auth, email, pass);
    if (cred.user.uid !== ADMIN_UID) {
      await signOut(auth);
      msg.textContent = '❌ هذا الحساب غير مخوّل للإدارة.';
      return;
    }
    msg.textContent = '';
    document.getElementById('adminLoginBox').hidden = true;
    document.getElementById('adminDashboardBox').hidden = false;
    loadAdminStudents();
    loadAdminVoices();
    loadAdminMaterials();
  } catch (e) {
    const code = e?.code || '';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      msg.textContent = 'تعذر الدخول: تأكد أن حساب الخادم موجود في Firebase Authentication لهذا المشروع، وأن البريد وكلمة المرور صحيحان.';
    } else if (code === 'auth/too-many-requests') {
      msg.textContent = 'تم تقييد المحاولات مؤقتًا. حاول مرة أخرى لاحقًا.';
    } else if (code === 'auth/unauthorized-domain') {
      msg.textContent = 'هذا النطاق غير مصرح به في إعدادات Firebase Authentication.';
    } else {
      msg.textContent = `تعذر الدخول (${code || 'خطأ غير معروف'}): ${e?.message || 'تحقق من إعدادات Firebase.'}`;
    }
  }
};

// حل مشكلة إعادة تعيين كلمة مرور الطالب (يعمل مباشرة عبر Cloud Function أو عبر إرسال رابط الاستعادة لبريد الطالب المسجل كحل بديل فوري)
window.resetPasswordFree = async function(studentUid, studentName, studentEmail, studentPhone) {
  const choice = prompt(
    `إعادة تعيين كلمة مرور الطالب (${studentName}):\n` +
    `1 - اكتب كلمة المرور الجديدة مباشرة (6 أحرف أو أرقام على الأقل) لتعيينها فوراً.\n` +
    `2 - أو اترك الخانة فارغة واضغط موافق لإرسال رابط تغيير الباسورد لإيميل الطالب (${studentEmail || 'غير مسجل'}).`
  );
  if (choice === null) return;

  const newPassword = choice.trim();

  // الخيار الثاني: إرسال رابط إعادة تعيين كلمة المرور مباشرة لبريد الطالب (يعمل بدون الحاجة لـ Cloud Functions)
  if (newPassword === '') {
    if (!studentEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(studentEmail)) {
      const enteredEmail = prompt(`لا يوجد إيميل مسجل للطالب (${studentName}). اكتب إيميل الطالب لإرسال رابط استعادة الباسورد إليه:`);
      if (!enteredEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(enteredEmail.trim())) {
        return alert('يرجى إدخال بريد إلكتروني صحيح.');
      }
      studentEmail = enteredEmail.trim().toLowerCase();
      if (studentPhone) {
        await updateDoc(doc(db, 'students', studentPhone), { email: studentEmail });
      }
    }
    try {
      await sendPasswordResetEmail(auth, studentEmail);
      alert(`✅ تم إرسال رابط إعادة تعيين كلمة المرور بنجاح إلى البريد الإلكتروني: ${studentEmail}`);
      loadAdminStudents();
    } catch (err) {
      alert('تعذر إرسال رابط الاستعادة: ' + err.message);
    }
    return;
  }

  // الخيار الأول: تعيين كلمة المرور مباشرة عبر Cloud Function مع معالجة الأخطاء بوضوح
  if (newPassword.length < 6) {
    return alert('كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل.');
  }
  if (!studentUid) {
    return alert('لا يوجد معرّف Firebase (UID) لهذا الطالب. يمكنك ترك الخانة فارغة لإرسال رابط الاستعادة على إيميله بدلاً من ذلك.');
  }

  try {
    const result = await resetStudentPasswordFunction({ targetUid: studentUid, newPassword });
    alert(result.data?.message || `✅ تم تغيير كلمة مرور الطالب (${studentName}) بنجاح!`);
  } catch (error) {
    console.error('Reset password function error:', error);
    // في حال عدم نشر Cloud Function على الخطة المجانية، نعرض بديل إرسال الرابط لإيميل الطالب فوراً
    if (studentEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(studentEmail)) {
      const fallback = confirm(
        `تعذر التغيير المباشر من الخادم (${error.code || 'الدالة غير مفعلة على خطة Firebase'}).\n` +
        `هل تريد إرسال رابط إعادة تعيين كلمة المرور مباشرة إلى إيميل الطالب (${studentEmail}) الآن؟`
      );
      if (fallback) {
        try {
          await sendPasswordResetEmail(auth, studentEmail);
          alert(`✅ تم إرسال رابط تغيير الباسورد إلى: ${studentEmail}`);
        } catch (e2) {
          alert('تعذر الإرسال: ' + e2.message);
        }
      }
    } else {
      alert('تعذر تغيير كلمة المرور: ' + (error.message || 'تأكد من تفعيل Cloud Functions أو أضف إيميل للطالب لإرسال رابط الاستعادة.'));
    }
  }
};

window.changeStudentPassword = window.resetPasswordFree;

// مسح تسجيل الطالب نهائياً من لوحة الخدام
window.deleteStudentRegistration = async function(phone, name) {
  if (!confirm(`⚠️ هل أنت متأكد من مسح تسجيل الطالب (${name}) نهائياً؟ لا يمكن التراجع عن هذا الإجراء.`)) {
    return;
  }
  try {
    const attSnap = await getDocs(collection(db, 'students', phone, 'attendance'));
    for (const attDoc of attSnap.docs) {
      await deleteDoc(attDoc.ref);
    }
    await deleteDoc(doc(db, 'students', phone));
    alert(`🗑️ تم مسح تسجيل (${name}) بنجاح.`);
    loadAdminStudents();
  } catch (error) {
    alert('حدث خطأ أثناء مسح التسجيل: ' + error.message);
  }
};

// تحميل الطلاب مع زرار قبول/رفض + زرار واتساب + مسح تسجيل + تعيين باسورد
window.loadAdminStudents = async function() {
  const box = document.getElementById('adminStudentsContainer');
  box.textContent = 'جاري التحميل...';
  const snap = await getDocs(collection(db, 'students'));
  if (snap.empty) {
    box.textContent = 'لا يوجد طلاب مسجلين حتى الآن.';
    return;
  }
  box.innerHTML = '';
  snap.forEach(d => {
    const s = d.data();
    const statusText = s.approvalStatus === 'approved' ? '✅ مقبول' : s.approvalStatus === 'rejected' ? '❌ مرفوض' : '⏳ قيد المراجعة';
    
    // رابط واتساب مصحح
    const waPhone = '2' + digits(s.phone);
    const waMessage = encodeURIComponent(`أهلاً يا ${s.name}، تم تفعيل حسابك في مدرسة القمص برثلماوس للشمامسة! تقدر دلوقتي تدخل على حسابك برقم موبايلك وتشوف كارنيه الحضور الخاص بيك (${s.studentCode}).`);
    const waLink = `https://wa.me/${waPhone}?text=${waMessage}`;

    const card = document.createElement('div');
    card.style.cssText = 'border:1px solid #eadcc6; border-radius:12px; padding:10px; margin-bottom:8px; background:#fffdf9;';
    card.innerHTML = `
      <div style="display:flex; gap:10px; align-items:center;">
        <img src="${esc(s.photoURL || '')}" style="width:50px; height:50px; border-radius:50%; object-fit:cover; border:1px solid var(--gold);">
        <div style="flex:1;">
          <strong>${esc(s.name)}</strong> <span style="font-size:11px; background:#f3e5c0; padding:2px 6px; border-radius:6px;">${esc(s.studentCode)}</span>
          <div style="font-size:11px; color:var(--muted);">${esc(s.phone)} • ${esc(s.grade)} • ${esc(s.rank)} • النقاط: ${Number(s.points) || 0}</div>
          <div style="font-size:11px; font-weight:bold; margin-top:2px;">${statusText}</div>
        </div>
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:8px;">
        ${s.approvalStatus !== 'approved' ? `<button class="btn btn-gold btn-sm" onclick="setStudentStatus('${digits(s.phone)}', 'approved')">قبول ✓</button>` : ''}
        ${s.approvalStatus !== 'rejected' ? `<button class="btn btn-danger btn-sm" onclick="setStudentStatus('${digits(s.phone)}', 'rejected')">رفض ✕</button>` : ''}
        ${s.approvalStatus === 'approved' ? `<a href="${waLink}" target="_blank" class="btn-wa">📲 إرسال تفعيل واتساب</a>` : ''}
        <button type="button" class="btn btn-danger btn-sm delete-reg-btn" style="background:#7f1d1d;">🗑️ مسح تسجيل</button>
        <button type="button" class="reset-password-btn" style="background:#fef3c7; color:#b45309; border:1px solid #f59e0b; padding:5px 10px; border-radius:8px; font-size:11px; font-weight:bold; cursor:pointer;">🔄 تعيين باسورد جديد</button>
      </div>
    `;
    const deleteRegButton = card.querySelector('.delete-reg-btn');
    if (deleteRegButton) {
      deleteRegButton.addEventListener('click', () => window.deleteStudentRegistration(s.phone, s.name));
    }
    const resetPasswordButton = card.querySelector('.reset-password-btn');
    if (resetPasswordButton) {
      resetPasswordButton.addEventListener('click', () => window.resetPasswordFree(s.uid, s.name, s.email, s.phone));
    }
    box.appendChild(card);
  });
};

window.setStudentStatus = async function(phone, status) {
  await updateDoc(doc(db, 'students', phone), { approvalStatus: status });
  loadAdminStudents();
};

// كاميرا مسح QR للحضور
let qrScanner = null;
let scanLock = false;

window.openQrCamera = function() {
  document.getElementById('btnOpenCam').hidden = true;
  document.getElementById('btnCloseCam').hidden = false;
  qrScanner = new Html5Qrcode("qrCamReader");
  qrScanner.start(
    { facingMode: "environment" },
    { fps: 10, qrbox: { width: 210, height: 210 } },
    async (codeText) => {
      if (scanLock) return;
      scanLock = true;
      await recordQrAttendance(codeText.trim());
      setTimeout(() => { scanLock = false; }, 3000);
    },
    () => {}
  ).catch(err => {
    alert("تعذر فتح الكاميرا: " + err);
    document.getElementById('btnOpenCam').hidden = false;
    document.getElementById('btnCloseCam').hidden = true;
  });
};

window.closeQrCamera = async function() {
  if (qrScanner) {
    await qrScanner.stop();
    qrScanner.clear();
    qrScanner = null;
  }
  document.getElementById('btnOpenCam').hidden = false;
  document.getElementById('btnCloseCam').hidden = true;
};

window.manualCheckIn = async function() {
  const input = document.getElementById('manualCodeInput');
  const code = input.value.trim().toUpperCase();
  if (!code) return;
  await recordQrAttendance(code);
  input.value = '';
};

async function recordQrAttendance(scannedCode) {
  const feedback = document.getElementById('scanFeedback');
  const type = document.getElementById('scanActivitySelect').value;
  const labels = { school: 'مدرسة الشمامسة', mass: 'القداس', vespers: 'العشية', tasbeha: 'التسبحة' };
  const date = todayKey();

  feedback.style.display = 'block';
  feedback.style.background = '#f3e5c0';
  feedback.style.color = '#3d0f16';
  feedback.textContent = 'جاري التحقق...';

  const snap = await getDocs(collection(db, 'students'));
  const found = snap.docs.find(d => d.data().studentCode?.toUpperCase() === scannedCode.toUpperCase());

  if (!found) {
    feedback.style.background = '#fdecea';
    feedback.style.color = '#b33939';
    feedback.textContent = `❌ كود غير موجود (${scannedCode})`;
    return;
  }

  const student = found.data();
  const attId = `${date}_${type}`;
  const attRef = doc(db, 'students', student.phone, 'attendance', attId);
  const attSnap = await getDoc(attRef);

  if (attSnap.exists()) {
    feedback.style.background = '#fff8e1';
    feedback.style.color = '#9a6700';
    feedback.textContent = `⚠️ ${student.name} مسجل حضور (${labels[type]}) اليوم بالفعل!`;
    return;
  }

  const newPts = (Number(student.points) || 0) + 10;
  await setDoc(attRef, { date, type, createdAt: serverTimestamp() });
  await updateDoc(doc(db, 'students', student.phone), { points: newPts });

  feedback.style.background = '#e8f5e9';
  feedback.style.color = '#1b5e20';
  feedback.textContent = `✅ تم تسجيل: ${student.name} (+10 نقاط) | الرصيد: ${newPts}`;
  loadAdminStudents();
}

// تحميل وحذف التسميعات الصوتية للأدمن
window.loadAdminVoices = async function() {
  const box = document.getElementById('adminVoicesContainer');
  box.textContent = 'جاري التحميل...';
  const snap = await getDocs(collection(db, 'voiceSubmissions'));
  if (snap.empty) {
    box.textContent = 'لا توجد تسميعات مرسلة بعد.';
    return;
  }
  box.innerHTML = '';
  snap.forEach(d => {
    const v = d.data();
    const div = document.createElement('div');
    div.style.cssText = 'border-bottom:1px solid #eee; padding:10px 0;';
    div.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div>
          <strong>${esc(v.studentName)}</strong> <small style="color:var(--muted);">(${esc(v.title)})</small>
        </div>
        <button type="button" class="btn btn-danger btn-sm delete-voice-btn">🗑️ حذف التسجيل</button>
      </div>
      <audio controls src="${esc(v.audioData)}" style="width:100%; margin-top:6px;"></audio>
    `;
    div.querySelector('.delete-voice-btn').addEventListener('click', () => window.deleteVoiceSubmission(d.id, v.studentName, v.title));
    box.appendChild(div);
  });
};

window.deleteVoiceSubmission = async function(voiceId, studentName, title) {
  if (!confirm(`هل تريد حذف التسجيل الصوتي (${title}) الخاص بالطالب (${studentName})؟`)) {
    return;
  }
  try {
    await deleteDoc(doc(db, 'voiceSubmissions', voiceId));
    loadAdminVoices();
  } catch (error) {
    alert('حدث خطأ أثناء حذف التسجيل الصوتي: ' + error.message);
  }
};

// تحميل وحذف ملفات PDF للأدمن
window.loadAdminMaterials = async function() {
  const box = document.getElementById('adminMaterialsContainer');
  if (!box) return;
  box.textContent = 'جاري التحميل...';
  const snap = await getDocs(collection(db, 'studyMaterials'));
  if (snap.empty) {
    box.textContent = 'لا توجد ملفات مرفوعة حالياً.';
    return;
  }
  box.innerHTML = '';
  snap.forEach(d => {
    const m = d.data();
    const div = document.createElement('div');
    div.style.cssText = 'border-bottom:1px solid #eee; padding:8px 0; display:flex; justify-content:space-between; align-items:center; gap:8px;';
    div.innerHTML = `
      <span style="font-size:13px;">📄 <strong>${esc(m.title)}</strong></span>
      <button type="button" class="btn btn-danger btn-sm delete-pdf-btn">🗑️ حذف الملف</button>
    `;
    div.querySelector('.delete-pdf-btn').addEventListener('click', () => window.deletePdfMaterial(d.id, m.title));
    box.appendChild(div);
  });
};

window.deletePdfMaterial = async function(materialId, title) {
  if (!confirm(`هل تريد حذف ملف (${title}) نهائياً؟`)) {
    return;
  }
  try {
    await deleteDoc(doc(db, 'studyMaterials', materialId));
    loadAdminMaterials();
  } catch (error) {
    alert('حدث خطأ أثناء حذف الملف: ' + error.message);
  }
};

// رفع PDF من الأدمن
window.uploadPdfMaterial = async function() {
  const title = document.getElementById('pdfTitleInput').value.trim();
  const fileInput = document.getElementById('pdfFileInput');
  const file = fileInput.files ? fileInput.files[0] : null;
  const msg = document.getElementById('pdfUploadMsg');
  if (!title || !file) return alert("اكتب العنوان واختر الملف.");
  if (file.size > 700 * 1024) return alert("حجم الملف كبير، الحد الأقصى 700 كيلوبايت.");

  msg.textContent = 'جاري الرفع...';
  const reader = new FileReader();
  reader.onload = async () => {
    await addDoc(collection(db, 'studyMaterials'), {
      title,
      fileName: file.name,
      fileData: reader.result,
      createdAt: serverTimestamp()
    });
    msg.textContent = '✅ تم رفع الملف بنجاح!';
    document.getElementById('pdfTitleInput').value = '';
    fileInput.value = '';
    loadAdminMaterials();
  };
  reader.readAsDataURL(file);
};

// إرسال إشعار من الأدمن
window.sendAdminNotification = async function() {
  const title = document.getElementById('notifTitleInput').value.trim();
  const body = document.getElementById('notifBodyInput').value.trim();
  const msg = document.getElementById('notifSendMsg');
  if (!title || !body) return alert("اكتب عنوان الإشعار ونص الرسالة.");
  await setDoc(doc(db, 'notifications', 'current'), {
    title,
    body,
    updatedAt: serverTimestamp()
  });
  msg.textContent = '✅ تم نشر الإشعار لجميع الطلاب!';
};


// ===== المساعد الذكي =====
let aiHistory = [];
function aiBubble(text, mine) {
  const log = document.getElementById('aiChatLog');
  const d = document.createElement('div');
  d.textContent = text; // textContent عشان نمنع حقن HTML
  d.style.cssText = `padding:9px 12px; border-radius:12px; margin:6px 0; font-size:13px; line-height:1.7; white-space:pre-wrap; ${mine ? 'background:var(--gold-light);' : 'background:#f3ece0;'}`;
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
