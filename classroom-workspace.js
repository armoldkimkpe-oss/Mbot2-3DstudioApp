import { createClient } from '@supabase/supabase-js';
import { hasProgramEvidence, practiceAttemptsStorageKey } from './src/practice-attempt-storage.mjs';

const app = document.querySelector('#app');
const accountLabel = document.querySelector('#account-label');
const signOutButton = document.querySelector('#signout');
const studentRoute = new URLSearchParams(location.search).has('join') || new URLSearchParams(location.hash.slice(1)).has('join');
const studentContextKey = 'mbot2_student_class_context_v1';
const authReturnTo = (() => {
  const requested = new URLSearchParams(location.search).get('returnTo');
  if (!requested) return null;
  try {
    const url = new URL(requested, location.origin);
    if (url.origin !== location.origin || !/\/(?:index|upgrade2)\.html$/.test(url.pathname)) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return null; }
})();
const challengeNames = [
  'Encoder Straight 50cm','Reverse Parking Bay','90° Gyro Right Corner','Left U-Turn Return','CyberPi Light & Sound','Repeat Loop Patrol',
  'Precision 100cm Sprint','Precision 160cm Mark','Ultrasonic Wall Stop','Single Barrier Bypass','Chicane Slalom','Autonomous Bumper',
  'Quad RGB Line Entry','East Curve Line Tracker','Full Oval Line Circuit','Diagonal 45° Vector','Triangle Waypoint','Canyon Corridor',
  'Double Switchback','mBot2 Grand Finale','MakeX navigation-grid route practice','MakeX object-to-zone practice',
  'MakeX positioning-to-storage practice','MakeX cross-field route practice','MakeX central-zone route practice','MakeX object-to-center practice'
].map((title, index) => ({ id: index + 1, title }));

const env = import.meta.env;
let supabase = null;
let currentUser = null;
let teacherDisplayName = '';
let pageRequest = 0;
let teacherClasses = [];
let currentClass = null;
let currentAssignments = [];
let currentMembers = [];
let currentSubmissions = [];
let studentClass = null;
let studentAssignments = [];
let studentSubmissions = [];

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function showMessage(message, type = 'notice') {
  const existing = document.querySelector('#page-message');
  if (!existing) return;
  existing.className = `notice message ${type}`;
  existing.textContent = message;
  existing.hidden = false;
}

function frame(content, title = 'Classroom workspace', subtitle = '') {
  app.innerHTML = `<section class="stack">
    <div><p class="eyebrow">mBot2 Studio · coaching loop</p><h1>${escapeHtml(title)}</h1>${subtitle ? `<p class="lead">${escapeHtml(subtitle)}</p>` : ''}</div>
    <div id="page-message" class="notice message" role="status" aria-live="polite" hidden></div>
    ${content}
    <p class="footer">Class, assignment, and review data are saved in your Supabase workspace.</p>
  </section>`;
}

function showSetupError(message) {
  frame(`<div class="notice error" role="alert">${escapeHtml(message)}</div>`, 'Connect your classroom account', 'The classroom uses Supabase to sign in and save work.');
}

function showAuth(mode = 'sign-in', message = '') {
  const signup = mode === 'sign-up';
  const hashJoinCode = new URLSearchParams(location.hash.slice(1)).get('join') || '';
  const queryJoinCode = new URLSearchParams(location.search).get('join') || '';
  const suppliedJoinCode = hashJoinCode || (queryJoinCode !== '1' ? queryJoinCode : '');
  frame(`<section class="panel narrow">
    <p class="eyebrow">${studentRoute ? 'Student access' : 'Teacher and coach access'}</p>
    <h2>${studentRoute ? 'Join your class' : signup ? 'Create your educator account' : 'Sign in'}</h2>
    <p class="muted">${studentRoute ? 'Use the class code from your teacher and a classroom name or pseudonym.' : 'Your classes and coaching work are private to your signed-in account.'}</p>
    ${studentRoute ? `<form id="student-join-form" class="form">
      <label class="field">16-character class code<input name="code" required minlength="16" maxlength="16" pattern="[A-Fa-f0-9]{16}" autocomplete="off" placeholder="For example: 4F8A…" value="${escapeHtml(suppliedJoinCode)}"></label>
      <label class="field">Classroom name or pseudonym<input name="displayName" required maxlength="40" autocomplete="nickname" placeholder="For example: Team Blue 1"></label>
      <button class="button primary" type="submit">Join class</button>
    </form><p class="help">Do not use your full name or other personal information.</p>` : `<form id="teacher-auth-form" class="form">
      ${signup ? `<label class="field">Your name<input name="displayName" required maxlength="80" autocomplete="name"></label>` : ''}
      <label class="field">Email<input name="email" type="email" required autocomplete="email"></label>
      <label class="field">Password<input name="password" type="password" required minlength="8" autocomplete="${signup ? 'new-password' : 'current-password'}"></label>
      <button class="button primary" type="submit">${signup ? 'Create account' : 'Sign in'}</button>
    </form><button id="toggle-auth" class="button quiet" type="button">${signup ? 'Already have an account? Sign in' : 'New teacher or coach? Create an account'}</button>`}
    ${message ? `<p class="notice error message" role="alert">${escapeHtml(message)}</p>` : ''}
  </section>`, studentRoute ? 'A practice space for your class' : 'Teach through real practice', studentRoute ? 'Your teacher’s assignments and feedback will appear here.' : 'Assign one robotics challenge, review student attempts, and give useful feedback.');

  if (studentRoute) document.querySelector('#student-join-form').addEventListener('submit', joinClass);
  else {
    document.querySelector('#teacher-auth-form').addEventListener('submit', event => submitTeacherAuth(event, signup));
    document.querySelector('#toggle-auth').addEventListener('click', () => showAuth(signup ? 'sign-in' : 'sign-up'));
  }
}

async function submitTeacherAuth(event, signup) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = signup ? 'Creating account…' : 'Signing in…';
  const values = new FormData(form);
  try {
    const result = signup
      ? await supabase.auth.signUp({ email: values.get('email').trim(), password: values.get('password'), options: { data: { display_name: values.get('displayName').trim() } } })
      : await supabase.auth.signInWithPassword({ email: values.get('email').trim(), password: values.get('password') });
    if (result.error) throw result.error;
    if (signup && !result.data.session) showAuth('sign-in', 'Account created. Check your email for a confirmation link, then sign in.');
  } catch (error) {
    showAuth(signup ? 'sign-up' : 'sign-in', error.message || 'Sign-in failed. Check your connection and account details.');
  }
}

function getStudentContext() {
  try { return JSON.parse(localStorage.getItem(studentContextKey) || 'null'); }
  catch { return null; }
}

async function joinClass(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Joining…';
  try {
    let sessionResult = await supabase.auth.getSession();
    if (sessionResult.error) throw sessionResult.error;
    if (sessionResult.data.session && !sessionResult.data.session.user.is_anonymous) {
      throw new Error('A teacher account is signed in on this browser. Open the student link in a separate browser profile so the teacher session stays signed in.');
    }
    if (!sessionResult.data.session) {
      const anonymousResult = await supabase.auth.signInAnonymously();
      if (anonymousResult.error) throw anonymousResult.error;
    }
    const result = await supabase.rpc('join_class_with_code', {
      p_join_code: values.get('code').trim().toUpperCase(),
      p_display_name: values.get('displayName').trim()
    });
    if (result.error) throw result.error;
    const joined = Array.isArray(result.data) ? result.data[0] : result.data;
    if (!joined?.success) throw new Error(joined?.message || 'The class code was not accepted. Check it with your teacher.');
    studentClass = { id: joined.joined_class_id, name: joined.joined_class_name, learnerLabel: joined.learner_label };
    localStorage.setItem(studentContextKey, JSON.stringify({ classId: studentClass.id, className: studentClass.name, learnerLabel: studentClass.learnerLabel }));
    await showStudentWorkspace();
  } catch (error) {
    showAuth('student', error.message || 'Could not join the class. Please try again.');
  }
}

async function onUserChanged(user) {
  currentUser = user;
  if (user && authReturnTo) {
    window.location.replace(authReturnTo);
    return;
  }
  const request = ++pageRequest;
  if (!user) {
    accountLabel.textContent = '';
    accountLabel.removeAttribute('title');
    signOutButton.hidden = true;
    teacherDisplayName = '';
    studentClass = null;
    teacherClasses = [];
    currentClass = null;
    if (studentRoute) {
      const saved = getStudentContext();
      if (saved) {
        try {
          const session = await supabase.auth.getSession();
          if (session.data.session?.user.is_anonymous) {
            studentClass = saved;
            await showStudentWorkspace();
            return;
          }
        } catch { /* show the join page below */ }
      }
      showAuth('student');
    } else showAuth('sign-in');
    return;
  }
  if (request !== pageRequest) return;
  signOutButton.hidden = false;
  if (studentRoute) {
    accountLabel.textContent = 'Student session';
    accountLabel.removeAttribute('title');
    if (!user.is_anonymous) {
      studentClass = null;
      accountLabel.textContent = user.email || 'Teacher account';
      showAuth('student', 'Open the student link in a separate browser profile from your teacher account.');
      return;
    }
    const saved = getStudentContext();
    if (saved) { studentClass = saved; await showStudentWorkspace(); }
    else showAuth('student');
    return;
  }
  if (user.is_anonymous) {
    await supabase.auth.signOut();
    showAuth('sign-in', 'Please sign in with your teacher or coach account.');
    return;
  }
  const profileResult = await supabase.from('profiles').select('display_name').eq('id', user.id).maybeSingle();
  if (request !== pageRequest) return;
  teacherDisplayName = profileResult.data?.display_name?.trim()
    || user.user_metadata?.display_name?.trim()
    || user.email
    || 'Coach';
  accountLabel.textContent = teacherDisplayName;
  accountLabel.title = user.email || teacherDisplayName;
  await loadTeacherClasses(request);
}

async function loadTeacherClasses(request) {
  frame('<div class="panel">Loading your classrooms from Supabase…</div>', 'Welcome back', 'Checking which classroom belongs to your account.');
  try {
    const result = await supabase.from('classes').select('id,name,grade_label,join_code,created_at').order('created_at', { ascending: true });
    if (request !== pageRequest) return;
    if (result.error) throw result.error;
    teacherClasses = result.data || [];
    if (teacherClasses.length === 1) await openTeacherClass(teacherClasses[0].id);
    else if (teacherClasses.length > 1) showClassChooser();
    else showCreateClass();
  } catch (error) {
    if (request === pageRequest) frame(`<div class="notice error" role="alert">We couldn’t load your classrooms: ${escapeHtml(error.message)}<br><br>Check your internet connection, then try again.</div><button id="retry-classes" class="button primary" type="button">Try again</button>`, 'Your sign-in worked', 'The classroom list could not be loaded yet.');
    document.querySelector('#retry-classes')?.addEventListener('click', () => loadTeacherClasses(pageRequest));
  }
}

function showClassChooser() {
  const cards = teacherClasses.map(item => `<article class="card class-card"><div><span class="badge">${escapeHtml(item.grade_label || 'Class')}</span><h2 style="margin-top:10px">${escapeHtml(item.name)}</h2></div><button class="button primary" type="button" data-open-class="${escapeHtml(item.id)}">Open classroom</button></article>`).join('');
  frame(`<div class="grid">${cards}</div>`, 'Choose your classroom', 'Select the class you want to work with.');
  app.querySelectorAll('[data-open-class]').forEach(button => button.addEventListener('click', () => openTeacherClass(button.dataset.openClass)));
}

function showCreateClass(message = '') {
  frame(`<section class="panel"><h2>Create your first classroom</h2><p class="muted">A classroom keeps one group’s assignments, learners, and practice reviews together.</p>
    <form id="create-class-form" class="form grid"><label class="field">Classroom name<input name="name" maxlength="100" required placeholder="For example: Innovation Lab"></label><label class="field">Grade or group<input name="gradeLabel" maxlength="80" placeholder="For example: Grade 5"></label><button class="button primary" type="submit">Create classroom</button></form>
    ${message ? `<p class="notice error message" role="alert">${escapeHtml(message)}</p>` : ''}</section>`, 'Your account is ready', 'Create a classroom to begin assigning practice.');
  app.querySelector('#create-class-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const result = await supabase.from('classes').insert({ teacher_id: currentUser.id, name: values.get('name').trim(), grade_label: values.get('gradeLabel').trim() }).select('id,name,grade_label,join_code,created_at').single();
    if (result.error) return showCreateClass(result.error.message);
    teacherClasses = [result.data];
    await openTeacherClass(result.data.id);
  });
}

async function openTeacherClass(classId) {
  const request = ++pageRequest;
  currentClass = teacherClasses.find(item => item.id === classId);
  if (!currentClass) return;
  frame('<div class="panel">Loading classroom work…</div>', currentClass.name, 'Loading assignments, learners, and student practice.');
  const [assignmentResult, memberResult] = await Promise.all([
    supabase.from('assignments').select('id,class_id,title,description,due_at,status,simulator_challenge_id,created_at').eq('class_id', classId).order('created_at', { ascending: false }),
    supabase.from('class_members').select('id,class_id,display_name,student_id,created_at').eq('class_id', classId).order('created_at', { ascending: true })
  ]);
  if (request !== pageRequest) return;
  const errors = [assignmentResult.error, memberResult.error].filter(Boolean);
  if (errors.length) {
    frame(`<div class="notice error" role="alert">Some classroom details could not load: ${escapeHtml(errors.map(error => error.message).join('; '))}</div><button id="retry-class" class="button primary" type="button">Reload classroom</button>`, currentClass.name, 'The class was found, but some details need to be refreshed.');
    document.querySelector('#retry-class').addEventListener('click', () => openTeacherClass(classId));
    return;
  }
  currentAssignments = assignmentResult.data || [];
  currentMembers = memberResult.data || [];
  const assignmentIds = currentAssignments.map(item => item.id);
  currentSubmissions = [];
  for (let offset = 0; assignmentIds.length; offset += 500) {
    const result = await supabase.from('assignment_submissions')
      .select('id,assignment_id,student_id,simulator_attempt_id,challenge_id,challenge_title,attempt_status,duration_sec,stars,score,program_snapshot,program_runs,started_at,ended_at,student_note,coach_feedback,reviewed_at,created_at')
      .in('assignment_id', assignmentIds)
      .order('created_at', { ascending: false })
      .range(offset, offset + 499);
    if (request !== pageRequest) return;
    if (result.error) {
      frame(`<div class="notice error" role="alert">Student practice could not load: ${escapeHtml(result.error.message)}</div><button id="retry-class" class="button primary" type="button">Reload classroom</button>`, currentClass.name, 'The class was found, but student practice needs to be refreshed.');
      document.querySelector('#retry-class').addEventListener('click', () => openTeacherClass(classId));
      return;
    }
    const rows = result.data || [];
    currentSubmissions.push(...rows);
    if (rows.length < 500) break;
  }
  renderTeacherWorkspace();
}

function renderTeacherWorkspace(message = '') {
  const classOptions = teacherClasses.map(item => `<option value="${escapeHtml(item.id)}" ${item.id === currentClass.id ? 'selected' : ''}>${escapeHtml(item.name)}</option>`).join('');
  const assignmentMarkup = currentAssignments.length ? currentAssignments.map(item => {
    const challenge = challengeNames.find(value => value.id === item.simulator_challenge_id);
    const attempts = currentSubmissions.filter(row => row.assignment_id === item.id);
    return `<article class="assignment"><div class="row wrap"><div><span class="badge ${item.status === 'published' ? 'green' : 'amber'}">${item.status === 'published' ? 'Assigned' : 'Paused'}</span><h3 style="margin-top:8px">${escapeHtml(item.title)}</h3><p class="muted">${escapeHtml(challenge?.title || 'No simulator challenge selected')} · ${attempts.length} practice attempts</p></div><button class="button small" data-toggle-assignment="${escapeHtml(item.id)}" data-next-status="${item.status === 'published' ? 'draft' : 'published'}" type="button">${item.status === 'published' ? 'Pause assignment' : 'Assign to students'}</button></div>${item.description ? `<p class="muted">${escapeHtml(item.description)}</p>` : ''}<div class="list">${attempts.map(row => renderReviewCard(row)).join('')}</div></article>`;
  }).join('') : '<div class="empty">No assignments yet. Create one challenge below to start your first practice loop.</div>';
  const memberMarkup = currentMembers.length ? `<div class="grid">${currentMembers.map(member => `<div class="card"><strong>${escapeHtml(member.display_name)}</strong><p class="muted">${member.student_id ? 'Joined with class code' : 'Teacher-added learner'}</p></div>`).join('')}</div>` : '<div class="empty">Students appear here after they join with the class code.</div>';
  frame(`<div class="row wrap"><div class="row wrap"><label class="field">Your classrooms<select id="class-switch">${classOptions}</select></label><span class="badge">${escapeHtml(currentClass.grade_label || 'Class')}</span></div><button id="refresh-class" class="button small" type="button">Refresh classroom</button></div>
    ${message ? `<div class="notice error" role="alert">${escapeHtml(message)}</div>` : ''}
    <div class="panel stack"><div><p class="eyebrow">Student join code</p><h2>Invite your class</h2><p class="muted">Students use this code on their own device. Ask them to choose a classroom pseudonym.</p></div><div class="row wrap"><code class="code">${escapeHtml(currentClass.join_code || 'Code unavailable')}</code><button class="button small" id="copy-class-invite" type="button">Copy student invite link</button></div></div>
    <div class="stats"><div class="stat"><strong>${currentMembers.length}</strong><span>learners in this class</span></div><div class="stat"><strong>${currentAssignments.filter(item => item.status === 'published').length}</strong><span>assigned challenges</span></div><div class="stat"><strong>${currentSubmissions.length}</strong><span>practice attempts</span></div><div class="stat"><strong>${currentSubmissions.filter(item => item.reviewed_at).length}</strong><span>attempts reviewed</span></div></div>
    <section class="stack"><div class="row wrap"><div><p class="eyebrow">Practice cycle</p><h2>Assignments and coach review</h2></div></div><div class="list">${assignmentMarkup}</div></section>
    <section class="stack"><div><p class="eyebrow">Step 1</p><h2>Assign a simulator challenge</h2><p class="muted">Choose one challenge and tell students what to test. It appears in their class as soon as it is assigned.</p></div><form id="assignment-form" class="panel form grid"><label class="field">Assignment name<input name="title" required maxlength="120" placeholder="For example: Navigate the slalom"></label><label class="field">Simulator challenge<select name="challengeId" required>${challengeNames.map(challenge => `<option value="${challenge.id}">${challenge.id}. ${escapeHtml(challenge.title)}</option>`).join('')}</select></label><label class="field">What should students focus on?<textarea name="description" maxlength="2000" placeholder="Give a goal, a constraint, or a question to reflect on."></textarea></label><label class="field">Due date (optional)<input name="dueAt" type="date"></label><button class="button primary" type="submit">Assign challenge</button></form></section>
    <section class="stack"><div><p class="eyebrow">Class roster</p><h2>Students</h2></div>${memberMarkup}</section>
    <div class="notice">Student scores are practice evidence from the simulator. Use the student’s run and your feedback to choose what they should try next.</div>`, currentClass.name, `Welcome, ${teacherDisplayName || 'coach'}. Assign a challenge, review each run, and help students choose a next step.`);
  document.querySelector('#class-switch').addEventListener('change', event => openTeacherClass(event.target.value));
  document.querySelector('#refresh-class').addEventListener('click', event => {
    event.currentTarget.disabled = true;
    openTeacherClass(currentClass.id);
  });
  document.querySelector('#copy-class-invite').addEventListener('click', async () => {
    const inviteUrl = new URL('./classroom-workspace.html?join=1', location.href);
    inviteUrl.hash = `join=${encodeURIComponent(currentClass.join_code || '')}`;
    try {
      await navigator.clipboard.writeText(inviteUrl.href);
      showMessage('Student invite link copied. Share it privately; students should open it on their own device.');
    } catch {
      showMessage(`Share this class code with students: ${currentClass.join_code || 'Code unavailable'}`, 'notice');
    }
  });
  document.querySelector('#assignment-form').addEventListener('submit', createAssignment);
  document.querySelectorAll('[data-toggle-assignment]').forEach(button => button.addEventListener('click', () => toggleAssignment(button)));
  document.querySelectorAll('[data-save-feedback]').forEach(button => button.addEventListener('click', () => saveFeedback(button)));
}

function renderReviewCard(row) {
  const learner = currentMembers.find(member => member.student_id === row.student_id)?.display_name || 'Student';
  const codeSnapshot = Array.isArray(row.program_snapshot) && row.program_snapshot.length
    ? `<details><summary>View submitted mBlock program (${row.program_runs || 0} runs)</summary><pre class="code-snapshot">${escapeHtml(JSON.stringify(row.program_snapshot, null, 2))}</pre></details>`
    : '<p class="muted">This older run has no saved program snapshot.</p>';
  return `<div class="card stack"><div class="row wrap"><div><strong>${escapeHtml(learner)} · ${escapeHtml(row.challenge_title)}</strong><p class="muted">${escapeHtml(row.attempt_status)} · ${row.duration_sec ?? '—'} seconds · ${row.stars ?? 0} stars${row.score == null ? '' : ` · score ${row.score}`}</p></div><span class="badge ${row.reviewed_at ? 'green' : 'amber'}">${row.reviewed_at ? 'Reviewed' : 'Needs your review'}</span></div>${codeSnapshot}${row.student_note ? `<p class="muted"><strong>Student reflection:</strong> ${escapeHtml(row.student_note)}</p>` : '<p class="muted">No reflection added.</p>'}${row.coach_feedback ? `<div class="feedback"><strong>Your feedback:</strong> ${escapeHtml(row.coach_feedback)}</div>` : ''}<label class="field">Feedback for the student<textarea data-feedback-for="${escapeHtml(row.id)}" maxlength="4000" placeholder="Name one thing that worked and one thing to try next.">${escapeHtml(row.coach_feedback || '')}</textarea></label><button class="button small primary" data-save-feedback="${escapeHtml(row.id)}" type="button">Save feedback</button></div>`;
}

async function createAssignment(event) {
  event.preventDefault();
  const values = new FormData(event.currentTarget);
  const result = await supabase.from('assignments').insert({
    class_id: currentClass.id,
    title: values.get('title').trim(),
    description: values.get('description').trim(),
    due_at: values.get('dueAt') || null,
    simulator_challenge_id: Number(values.get('challengeId')),
    status: 'published'
  });
  if (result.error) return renderTeacherWorkspace(result.error.message);
  await openTeacherClass(currentClass.id);
}

async function toggleAssignment(button) {
  const result = await supabase.from('assignments').update({ status: button.dataset.nextStatus }).eq('id', button.dataset.toggleAssignment);
  if (result.error) return showMessage(result.error.message, 'notice error');
  await openTeacherClass(currentClass.id);
}

async function saveFeedback(button) {
  const submissionId = button.dataset.saveFeedback;
  const feedback = document.querySelector(`[data-feedback-for="${CSS.escape(submissionId)}"]`).value.trim();
  if (!feedback) return showMessage('Add feedback before marking this practice run as reviewed.', 'notice error');
  const result = await supabase.from('assignment_submissions').update({ coach_feedback: feedback, reviewed_at: new Date().toISOString(), reviewed_by: currentUser.id }).eq('id', submissionId);
  if (result.error) return showMessage(result.error.message, 'notice error');
  await openTeacherClass(currentClass.id);
}

async function showStudentWorkspace() {
  if (!studentClass) return showAuth('student');
  const request = ++pageRequest;
  frame('<div class="panel">Loading your assignments…</div>', `Hello, ${studentClass.learnerLabel || 'student'}`, studentClass.name);
  try {
    const assignmentsResult = await supabase.from('assignments').select('id,title,description,due_at,simulator_challenge_id,status').eq('class_id', studentClass.id).order('due_at', { ascending: true });
    if (assignmentsResult.error) throw assignmentsResult.error;
    const data = assignmentsResult.data || [];
    const ids = data.map(item => item.id);
    const submissionsResult = ids.length
      ? await supabase.from('assignment_submissions').select('id,assignment_id,simulator_attempt_id,challenge_title,attempt_status,duration_sec,stars,score,program_snapshot,program_runs,student_note,coach_feedback,reviewed_at,created_at').in('assignment_id', ids).order('created_at', { ascending: false })
      : { data: [], error: null };
    if (submissionsResult.error) throw submissionsResult.error;
    if (request !== pageRequest) return;
    studentAssignments = data;
    studentSubmissions = submissionsResult.data || [];
    renderStudentWorkspace();
  } catch (error) {
    if (request === pageRequest) frame(`<div class="notice error" role="alert">We couldn’t load your assignments: ${escapeHtml(error.message)}</div><button id="retry-student" class="button primary" type="button">Try again</button>`, `Hello, ${studentClass.learnerLabel || 'student'}`, studentClass.name);
    document.querySelector('#retry-student')?.addEventListener('click', showStudentWorkspace);
  }
}

function getLocalAttempts() {
  const studentId = currentUser?.id;
  const storageKey = practiceAttemptsStorageKey(studentId);
  if (!storageKey) return [];
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(saved) ? saved.filter(item => item && typeof item.id === 'string') : [];
  } catch { return []; }
}

function renderStudentWorkspace() {
  const attempts = getLocalAttempts();
  const content = studentAssignments.length ? studentAssignments.map(assignment => {
    const acceptingWork = assignment.status === 'published';
    const challenge = challengeNames.find(item => item.id === assignment.simulator_challenge_id);
    const submissions = studentSubmissions.filter(item => item.assignment_id === assignment.id);
    const submittedIds = new Set(submissions.map(item => item.simulator_attempt_id));
    const matchingAttempts = attempts.filter(item => item.assignmentId === assignment.id && Number(item.challengeId) === assignment.simulator_challenge_id && ['completed','abandoned','interrupted'].includes(item.status) && !submittedIds.has(item.id));
    const pending = matchingAttempts.filter(hasProgramEvidence);
    const programHint = acceptingWork && matchingAttempts.some(item => !pending.includes(item))
      ? '<p class="notice">This run has no submit-ready program snapshot. Make sure your program has 100 or fewer blocks and is under 100 KiB, then run it again before you submit.</p>'
      : '';
    const runLink = challenge && acceptingWork ? `<a class="button primary" href="./upgrade2.html?challenge=${assignment.simulator_challenge_id}&assignment=${encodeURIComponent(assignment.id)}&student=${encodeURIComponent(currentUser.id)}" target="_blank" rel="noopener">Open ${escapeHtml(challenge.title)}</a>` : '';
    const submit = acceptingWork && pending.length ? `<label class="field">What did you test or change? (optional)<textarea data-note-for="${escapeHtml(assignment.id)}" maxlength="2000" placeholder="Tell your coach what you tried."></textarea></label><button class="button small primary" type="button" data-submit-assignment="${escapeHtml(assignment.id)}">Send ${pending.length} attempt${pending.length === 1 ? '' : 's'} to coach</button>` : '';
    const evidence = submissions.map(row => `<div class="card"><div class="row wrap"><strong>${escapeHtml(row.challenge_title)}</strong><span class="badge ${row.reviewed_at ? 'green' : 'amber'}">${row.reviewed_at ? 'Coach reviewed' : 'Sent to coach'}</span></div><p class="muted">${escapeHtml(row.attempt_status)} · ${row.duration_sec ?? '—'} seconds · ${row.stars} stars${row.score == null ? '' : ` · score ${row.score}`}</p>${row.student_note ? `<p class="muted">Your note: ${escapeHtml(row.student_note)}</p>` : ''}${row.coach_feedback ? `<div class="feedback"><strong>Coach feedback:</strong> ${escapeHtml(row.coach_feedback)}</div>` : ''}</div>`).join('');
    return `<article class="assignment"><div class="row wrap"><div><span class="badge ${acceptingWork ? 'green' : 'amber'}">${acceptingWork ? 'Assigned' : 'Paused'}</span><h2 style="margin-top:9px">${escapeHtml(assignment.title)}</h2><p class="muted">${escapeHtml(challenge?.title || 'Your teacher has not chosen a simulator challenge yet.')}${assignment.due_at ? ` · Due ${escapeHtml(new Date(`${assignment.due_at}T00:00:00`).toLocaleDateString())}` : ''}</p></div>${runLink}</div>${assignment.description ? `<p class="muted">${escapeHtml(assignment.description)}</p>` : ''}${programHint}${acceptingWork ? submit : '<p class="muted">This assignment is paused. You can still see your submitted work and coach feedback.</p>'}${evidence ? `<div class="list">${evidence}</div>` : ''}</article>`;
  }).join('') : '<div class="empty">Your teacher has not assigned a challenge yet. Check back later.</div>';
  frame(`<div class="row wrap"><div><span class="badge">${escapeHtml(studentClass.name)}</span><p class="muted">Your work is saved after you send it to your teacher or coach.</p></div><button id="leave-student" class="button small" type="button">Leave this device</button></div><div class="list">${content}</div>`, `Hello, ${studentClass.learnerLabel || 'student'}`, 'Choose an assignment, practice in the simulator, then send your run to your coach.');
  document.querySelector('#leave-student').addEventListener('click', async () => {
    localStorage.removeItem(studentContextKey);
    studentClass = null;
    await supabase.auth.signOut();
  });
  app.querySelectorAll('[data-submit-assignment]').forEach(button => button.addEventListener('click', () => submitAttempts(button)));
}

async function submitAttempts(button) {
  const assignmentId = button.dataset.submitAssignment;
  const assignment = studentAssignments.find(item => item.id === assignmentId);
  const challengeId = Number(assignment?.simulator_challenge_id);
  const submitted = new Set(studentSubmissions.filter(item => item.assignment_id === assignmentId).map(item => item.simulator_attempt_id));
  const attempts = getLocalAttempts().filter(item => item.assignmentId === assignmentId && Number(item.challengeId) === challengeId && ['completed','abandoned','interrupted'].includes(item.status) && hasProgramEvidence(item) && !submitted.has(item.id));
  if (!attempts.length) return showMessage('There is no new run with a saved mBlock program. Run your blocks and finish the mission first.', 'notice');
  const session = await supabase.auth.getSession();
  if (session.error) return showMessage(session.error.message, 'notice error');
  const studentId = session.data.session?.user.id;
  if (!studentId) return showMessage('Your student session ended. Join the class again.', 'notice error');
  button.disabled = true;
  const note = document.querySelector(`[data-note-for="${CSS.escape(assignmentId)}"]`)?.value.trim().slice(0, 2000) || '';
  const rows = attempts.map(item => ({
    assignment_id: assignmentId,
    student_id: studentId,
    simulator_attempt_id: item.id.slice(0, 80),
    challenge_id: challengeId,
    challenge_title: String(item.challengeTitle || assignment.title).slice(0, 160),
    attempt_status: item.status,
    duration_sec: Number.isInteger(item.durationSec) ? Math.max(0, Math.min(86400, item.durationSec)) : null,
    stars: Number.isInteger(item.stars) ? Math.max(0, Math.min(3, item.stars)) : 0,
    score: Number.isInteger(item.score) && item.score >= 0 ? item.score : null,
    program_snapshot: item.programSnapshot,
    program_runs: item.programRuns,
    started_at: validIso(item.startedAt),
    ended_at: validIso(item.endedAt),
    student_note: note
  }));
  const result = await supabase.from('assignment_submissions').insert(rows);
  if (result.error) {
    button.disabled = false;
    if (result.error.code === '23505') return showMessage('These runs were already sent to your coach. Refresh to see them.', 'notice');
    return showMessage(`We could not send your runs: ${result.error.message}`, 'notice error');
  }
  await showStudentWorkspace();
  showMessage(`Sent ${rows.length} practice run${rows.length === 1 ? '' : 's'} to your coach.`, 'notice success');
}

function validIso(value) {
  return value && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
}

async function signOut() {
  const result = await supabase.auth.signOut();
  if (result.error) showMessage(result.error.message, 'notice error');
}

signOutButton.addEventListener('click', signOut);
window.addEventListener('focus', () => {
  if (document.hidden) return;
  if (studentRoute && studentClass) showStudentWorkspace();
  else if (!studentRoute && currentUser && currentClass) openTeacherClass(currentClass.id);
});

if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) {
  showSetupError('Supabase is not configured for this app. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local, then restart the classroom app.');
} else {
  try {
    supabase = createClient(env.VITE_SUPABASE_URL.trim(), env.VITE_SUPABASE_ANON_KEY.trim());
    supabase.auth.onAuthStateChange((_event, session) => setTimeout(() => onUserChanged(session?.user || null), 0));
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      onUserChanged(data.session?.user || null);
    }).catch(error => showSetupError(`Could not connect to Supabase: ${error.message}`));
  } catch (error) {
    showSetupError(`Supabase setup is invalid: ${error.message}`);
  }
}
