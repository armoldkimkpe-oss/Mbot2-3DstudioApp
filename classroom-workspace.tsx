import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { hasProgramEvidence, practiceAttemptsStorageKey } from './src/practice-attempt-storage.mjs';
import './classroom-workspace.css';

type AuthMode = 'sign-in' | 'sign-up' | 'student';
type MessageTone = 'error' | 'success' | 'info';
type ViewName = 'loading' | 'setup-error' | 'error' | 'auth' | 'choose-class' | 'create-class' | 'teacher' | 'student';

interface PageView {
  name: ViewName;
  message?: string;
  tone?: MessageTone;
  authMode?: AuthMode;
}

interface Classroom {
  id: string;
  name: string;
  grade_label: string | null;
  join_code: string | null;
  created_at: string;
}

interface ClassMember {
  id: string;
  class_id: string;
  display_name: string;
  student_id: string | null;
  created_at: string;
}

interface Assignment {
  id: string;
  class_id?: string;
  title: string;
  description: string;
  due_at: string | null;
  status: 'draft' | 'published';
  simulator_challenge_id: number;
  created_at?: string;
}

interface Submission {
  id: string;
  assignment_id: string;
  student_id?: string;
  simulator_attempt_id: string;
  challenge_id?: number;
  challenge_title: string;
  attempt_status: string;
  duration_sec: number | null;
  stars: number;
  score: number | null;
  program_snapshot?: unknown;
  program_runs?: number;
  started_at?: string | null;
  ended_at?: string | null;
  student_note?: string;
  coach_feedback?: string;
  reviewed_at: string | null;
  created_at: string;
}

interface StudentClass {
  classId: string;
  className: string;
  learnerLabel: string;
}

interface PracticeAttempt {
  id: string;
  assignmentId: string;
  challengeId: string | number;
  challengeTitle?: string;
  status: string;
  durationSec?: number;
  stars?: number;
  score?: number | null;
  programSnapshot?: unknown;
  programRuns?: number;
  startedAt?: string;
  endedAt?: string;
}

interface JoinResult {
  success: boolean;
  joined_class_id: string;
  joined_class_name: string;
  learner_label: string;
  message?: string;
}

const studentContextKey = 'mbot2_student_class_context_v1';
const challengeNames = [
  'Encoder Straight 50cm', 'Reverse Parking Bay', '90° Gyro Right Corner', 'Left U-Turn Return', 'CyberPi Light & Sound', 'Repeat Loop Patrol',
  'Precision 100cm Sprint', 'Precision 160cm Mark', 'Ultrasonic Wall Stop', 'Single Barrier Bypass', 'Chicane Slalom', 'Autonomous Bumper',
  'Quad RGB Line Entry', 'East Curve Line Tracker', 'Full Oval Line Circuit', 'Diagonal 45° Vector', 'Triangle Waypoint', 'Canyon Corridor',
  'Double Switchback', 'mBot2 Grand Finale', 'MakeX navigation-grid route practice', 'MakeX object-to-zone practice',
  'MakeX positioning-to-storage practice', 'MakeX cross-field route practice', 'MakeX central-zone route practice', 'MakeX object-to-center practice'
].map((title, index) => ({ id: index + 1, title }));

const studentRoute = new URLSearchParams(window.location.search).has('join')
  || new URLSearchParams(window.location.hash.slice(1)).has('join');
const authReturnTo = (() => {
  const requested = new URLSearchParams(window.location.search).get('returnTo');
  if (!requested) return null;
  try {
    const url = new URL(requested, window.location.origin);
    if (url.origin !== window.location.origin || !/\/(?:index|upgrade2)\.html$/.test(url.pathname)) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
})();

function errorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? 'Unknown error');
  if (/program_snapshot|program_runs|schema cache|column .* does not exist/i.test(message)) {
    return 'The Supabase database is missing a classroom update required by this page. Apply all files in supabase/migrations in filename order, then refresh.';
  }
  if (/relation .* does not exist|could not find the table/i.test(message)) {
    return 'The classroom database tables are missing. Apply the SQL migrations in supabase/migrations in filename order, then refresh.';
  }
  if (/join_class_with_code/i.test(message)) {
    return 'The student-join database update is missing. Apply the SQL migrations in supabase/migrations in filename order, then refresh.';
  }
  return message;
}

function storedStudentClass(): StudentClass | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(studentContextKey) || 'null');
    if (!value || typeof value !== 'object') return null;
    const row = value as Record<string, unknown>;
    if (typeof row.classId !== 'string' || typeof row.className !== 'string' || typeof row.learnerLabel !== 'string') return null;
    return { classId: row.classId, className: row.className, learnerLabel: row.learnerLabel };
  } catch {
    return null;
  }
}

function localPracticeAttempts(ownerId: string | undefined): PracticeAttempt[] {
  const key = practiceAttemptsStorageKey(ownerId);
  if (!key) return [];
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value.filter((item): item is PracticeAttempt => Boolean(item && typeof item.id === 'string')) : [];
  } catch {
    return [];
  }
}

function App() {
  const env = import.meta.env;
  const { client, setupError } = useMemo(() => {
    if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) {
      return { client: null, setupError: 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local, then restart the classroom app.' };
    }
    try {
      return { client: createClient(env.VITE_SUPABASE_URL.trim(), env.VITE_SUPABASE_ANON_KEY.trim()), setupError: null };
    } catch (error) {
      return { client: null, setupError: errorText(error) };
    }
  }, [env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY]);

  const [view, setView] = useState<PageView>({ name: 'loading' });
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [accountName, setAccountName] = useState('');
  const [classes, setClasses] = useState<Classroom[]>([]);
  const classesRef = useRef<Classroom[]>([]);
  const [currentClass, setCurrentClass] = useState<Classroom | null>(null);
  const [members, setMembers] = useState<ClassMember[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [studentClass, setStudentClass] = useState<StudentClass | null>(null);
  const [studentAssignments, setStudentAssignments] = useState<Assignment[]>([]);
  const [studentSubmissions, setStudentSubmissions] = useState<Submission[]>([]);
  const [authMode, setAuthMode] = useState<AuthMode>(studentRoute ? 'student' : 'sign-in');
  const [busy, setBusy] = useState(false);
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [studentNotes, setStudentNotes] = useState<Record<string, string>>({});
  const requestRef = useRef(0);

  useEffect(() => {
    classesRef.current = classes;
  }, [classes]);

  const openTeacherClass = useCallback(async (classId: string, availableClasses = classesRef.current, clientOverride?: SupabaseClient): Promise<boolean> => {
    const db = clientOverride ?? client;
    if (!db) return false;
    const request = ++requestRef.current;
    const selectedClass = availableClasses.find(item => item.id === classId);
    if (!selectedClass) return false;
    setCurrentClass(selectedClass);
    setView({ name: 'loading' });
    try {
      const [assignmentResult, memberResult] = await Promise.all([
        db.from('assignments').select('id,class_id,title,description,due_at,status,simulator_challenge_id,created_at').eq('class_id', classId).order('created_at', { ascending: false }),
        db.from('class_members').select('id,class_id,display_name,student_id,created_at').eq('class_id', classId).order('created_at', { ascending: true })
      ]);
      if (request !== requestRef.current) return false;
      if (assignmentResult.error) throw assignmentResult.error;
      if (memberResult.error) throw memberResult.error;
      const nextAssignments = (assignmentResult.data || []) as Assignment[];
      const nextMembers = (memberResult.data || []) as ClassMember[];
      const nextSubmissions: Submission[] = [];
      const ids = nextAssignments.map(item => item.id);
      for (let offset = 0; ids.length; offset += 500) {
        const result = await db.from('assignment_submissions')
          .select('id,assignment_id,student_id,simulator_attempt_id,challenge_id,challenge_title,attempt_status,duration_sec,stars,score,program_snapshot,program_runs,started_at,ended_at,student_note,coach_feedback,reviewed_at,created_at')
          .in('assignment_id', ids)
          .order('created_at', { ascending: false })
          .range(offset, offset + 499);
        if (request !== requestRef.current) return false;
        if (result.error) throw result.error;
        const rows = (result.data || []) as Submission[];
        nextSubmissions.push(...rows);
        if (rows.length < 500) break;
      }
      setAssignments(nextAssignments);
      setMembers(nextMembers);
      setSubmissions(nextSubmissions);
      setView({ name: 'teacher' });
      return true;
    } catch (error) {
      if (request === requestRef.current) setView({ name: 'error', message: errorText(error) });
      return false;
    }
  }, [client]);

  const loadTeacherClasses = useCallback(async (db: SupabaseClient, availableUser: User) => {
    const request = ++requestRef.current;
    setCurrentClass(null);
    setView({ name: 'loading' });
    try {
      const result = await db.from('classes').select('id,name,grade_label,join_code,created_at').order('created_at', { ascending: true });
      if (request !== requestRef.current) return;
      if (result.error) throw result.error;
      const rows = (result.data || []) as Classroom[];
      classesRef.current = rows;
      setClasses(rows);
      if (rows.length === 1) await openTeacherClass(rows[0].id, rows, db);
      else if (rows.length > 1) setView({ name: 'choose-class' });
      else setView({ name: 'create-class' });
    } catch (error) {
      if (request === requestRef.current) setView({ name: 'error', message: errorText(error) });
    }
  }, [openTeacherClass]);

  const loadStudentWorkspace = useCallback(async (db: SupabaseClient, savedClass: StudentClass): Promise<boolean> => {
    const request = ++requestRef.current;
    setStudentClass(savedClass);
    setView({ name: 'loading' });
    try {
      const assignmentResult = await db.from('assignments')
        .select('id,title,description,due_at,simulator_challenge_id,status')
        .eq('class_id', savedClass.classId)
        .order('due_at', { ascending: true });
      if (assignmentResult.error) throw assignmentResult.error;
      const rows = (assignmentResult.data || []) as Assignment[];
      const ids = rows.map(item => item.id);
      const submissionResult = ids.length
        ? await db.from('assignment_submissions')
          .select('id,assignment_id,simulator_attempt_id,challenge_title,attempt_status,duration_sec,stars,score,program_snapshot,program_runs,student_note,coach_feedback,reviewed_at,created_at')
          .in('assignment_id', ids)
          .order('created_at', { ascending: false })
        : { data: [], error: null };
      if (submissionResult.error) throw submissionResult.error;
      if (request !== requestRef.current) return false;
      setStudentAssignments(rows);
      setStudentSubmissions((submissionResult.data || []) as Submission[]);
      setView({ name: 'student' });
      return true;
    } catch (error) {
      if (request === requestRef.current) setView({ name: 'error', message: errorText(error) });
      return false;
    }
  }, []);

  const handleUser = useCallback(async (user: User | null) => {
    if (!client) return;
    const request = ++requestRef.current;
    setCurrentUser(user);
    if (user && authReturnTo) {
      window.location.replace(authReturnTo);
      return;
    }
    if (!user) {
      setAccountName('');
      setClasses([]);
      classesRef.current = [];
      setCurrentClass(null);
      setStudentClass(null);
      setAssignments([]);
      setMembers([]);
      setSubmissions([]);
      setStudentAssignments([]);
      setStudentSubmissions([]);
      setAuthMode(studentRoute ? 'student' : 'sign-in');
      setView({ name: 'auth', authMode: studentRoute ? 'student' : 'sign-in' });
      return;
    }
    if (studentRoute) {
      if (!user.is_anonymous) {
        setAccountName(user.email || 'Teacher account');
        setAuthMode('student');
        setView({ name: 'auth', authMode: 'student', message: 'Open the student invite in a separate browser profile so you do not replace your teacher session.', tone: 'error' });
        return;
      }
      setAccountName('Student session');
      const saved = storedStudentClass();
      if (saved) await loadStudentWorkspace(client, saved);
      else {
        setAuthMode('student');
        setView({ name: 'auth', authMode: 'student' });
      }
      return;
    }
    if (user.is_anonymous) {
      await client.auth.signOut();
      setAuthMode('sign-in');
      setView({ name: 'auth', authMode: 'sign-in', message: 'Please sign in with your teacher or coach account.', tone: 'error' });
      return;
    }
    const profileResult = await client.from('profiles').select('display_name').eq('id', user.id).maybeSingle();
    if (request !== requestRef.current) return;
    const profileName = profileResult.data?.display_name;
    const registeredName = typeof user.user_metadata?.display_name === 'string' ? user.user_metadata.display_name : '';
    const name = profileName?.trim() || registeredName.trim() || user.email || 'Coach';
    setAccountName(name);
    await loadTeacherClasses(client, user);
  }, [client, loadStudentWorkspace, loadTeacherClasses]);

  useEffect(() => {
    if (!client) {
      setView({ name: 'setup-error', message: setupError || 'Supabase could not be initialized.' });
      return;
    }
    let active = true;
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => {
        if (active) void handleUser(session?.user ?? null);
      }, 0);
    });
    client.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) throw error;
      void handleUser(data.session?.user ?? null);
    }).catch(error => {
      if (active) setView({ name: 'setup-error', message: `Could not connect to Supabase: ${errorText(error)}` });
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [client, handleUser, setupError]);

  useEffect(() => {
    const onFocus = () => {
      if (document.hidden || !client) return;
      if (studentRoute && studentClass) void loadStudentWorkspace(client, studentClass);
      else if (!studentRoute && currentClass) void openTeacherClass(currentClass.id);
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [client, currentClass, loadStudentWorkspace, openTeacherClass, studentClass]);

  async function submitTeacherAuth(event: FormEvent<HTMLFormElement>, mode: Exclude<AuthMode, 'student'>) {
    event.preventDefault();
    if (!client) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const email = String(values.get('email') || '').trim();
      const password = String(values.get('password') || '');
      const result = mode === 'sign-up'
        ? await client.auth.signUp({ email, password, options: { data: { display_name: String(values.get('displayName') || '').trim() } } })
        : await client.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (mode === 'sign-up' && !result.data.session) {
        setView({ name: 'auth', authMode: 'sign-in', message: 'Account created. Check your email for a confirmation link, then sign in.', tone: 'success' });
        setAuthMode('sign-in');
      }
    } catch (error) {
      setView({ name: 'auth', authMode: mode, message: errorText(error), tone: 'error' });
    } finally {
      setBusy(false);
    }
  }

  async function joinClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const sessionResult = await client.auth.getSession();
      if (sessionResult.error) throw sessionResult.error;
      if (sessionResult.data.session && !sessionResult.data.session.user.is_anonymous) {
        throw new Error('A teacher account is signed in on this browser. Open the student invite in a separate browser profile.');
      }
      if (!sessionResult.data.session) {
        const anonymousResult = await client.auth.signInAnonymously();
        if (anonymousResult.error) throw anonymousResult.error;
      }
      const result = await client.rpc('join_class_with_code', {
        p_join_code: String(values.get('code') || '').trim().toUpperCase(),
        p_display_name: String(values.get('displayName') || '').trim()
      });
      if (result.error) throw result.error;
      const joined = (Array.isArray(result.data) ? result.data[0] : result.data) as JoinResult | null;
      if (!joined?.success) throw new Error(joined?.message || 'The class code was not accepted. Check it with your teacher.');
      const nextClass = { classId: joined.joined_class_id, className: joined.joined_class_name, learnerLabel: joined.learner_label };
      localStorage.setItem(studentContextKey, JSON.stringify(nextClass));
      setStudentClass(nextClass);
      await loadStudentWorkspace(client, nextClass);
    } catch (error) {
      setView({ name: 'auth', authMode: 'student', message: errorText(error), tone: 'error' });
    } finally {
      setBusy(false);
    }
  }

  async function createClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !currentUser) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const result = await client.from('classes').insert({
        teacher_id: currentUser.id,
        name: String(values.get('name') || '').trim(),
        grade_label: String(values.get('gradeLabel') || '').trim()
      }).select('id,name,grade_label,join_code,created_at').single();
      if (result.error) throw result.error;
      const rows = [result.data as Classroom];
      classesRef.current = rows;
      setClasses(rows);
      await openTeacherClass(rows[0].id, rows, client);
    } catch (error) {
      setView({ name: 'create-class', message: errorText(error), tone: 'error' });
    } finally {
      setBusy(false);
    }
  }

  async function createAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !currentClass) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const result = await client.from('assignments').insert({
        class_id: currentClass.id,
        title: String(values.get('title') || '').trim(),
        description: String(values.get('description') || '').trim(),
        due_at: values.get('dueAt') || null,
        simulator_challenge_id: Number(values.get('challengeId')),
        status: 'published'
      });
      if (result.error) throw result.error;
      await openTeacherClass(currentClass.id);
    } catch (error) {
      setView({ name: 'error', message: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  async function toggleAssignment(assignment: Assignment) {
    if (!client || !currentClass) return;
    setBusy(true);
    try {
      const result = await client.from('assignments').update({ status: assignment.status === 'published' ? 'draft' : 'published' }).eq('id', assignment.id);
      if (result.error) throw result.error;
      await openTeacherClass(currentClass.id);
    } catch (error) {
      setView({ name: 'error', message: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  async function saveFeedback(submission: Submission) {
    if (!client || !currentClass || !currentUser) return;
    const feedback = (feedbackDrafts[submission.id] ?? submission.coach_feedback ?? '').trim();
    if (!feedback) {
      setView({ name: 'teacher', message: 'Add feedback before marking this practice run as reviewed.', tone: 'error' });
      return;
    }
    setBusy(true);
    try {
      const result = await client.from('assignment_submissions').update({
        coach_feedback: feedback,
        reviewed_at: new Date().toISOString(),
        reviewed_by: currentUser.id
      }).eq('id', submission.id);
      if (result.error) throw result.error;
      if (await openTeacherClass(currentClass.id)) {
        setView({ name: 'teacher', message: 'Feedback saved for the student.', tone: 'success' });
      }
    } catch (error) {
      setView({ name: 'error', message: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  async function submitAttempts(assignment: Assignment) {
    if (!client || !currentUser || !studentClass) return;
    const challengeId = Number(assignment.simulator_challenge_id);
    const alreadySubmitted = new Set(studentSubmissions.filter(item => item.assignment_id === assignment.id).map(item => item.simulator_attempt_id));
    const attempts = localPracticeAttempts(currentUser.id).filter(item => item.assignmentId === assignment.id
      && Number(item.challengeId) === challengeId
      && ['completed', 'abandoned', 'interrupted'].includes(item.status)
      && hasProgramEvidence(item)
      && !alreadySubmitted.has(item.id));
    if (!attempts.length) {
      setView({ name: 'student', message: 'There is no new run with a saved mBlock program. Run your blocks and finish the mission first.', tone: 'info' });
      return;
    }
    setBusy(true);
    try {
      const session = await client.auth.getSession();
      if (session.error) throw session.error;
      const studentId = session.data.session?.user.id;
      if (!studentId) throw new Error('Your student session ended. Join the class again.');
      const note = (studentNotes[assignment.id] || '').trim().slice(0, 2000);
      const rows = attempts.map(item => ({
        assignment_id: assignment.id,
        student_id: studentId,
        simulator_attempt_id: item.id.slice(0, 80),
        challenge_id: challengeId,
        challenge_title: String(item.challengeTitle || assignment.title).slice(0, 160),
        attempt_status: item.status,
        duration_sec: Number.isInteger(item.durationSec) ? Math.max(0, Math.min(86400, item.durationSec!)) : null,
        stars: Number.isInteger(item.stars) ? Math.max(0, Math.min(3, item.stars!)) : 0,
        score: Number.isInteger(item.score) && Number(item.score) >= 0 ? item.score : null,
        program_snapshot: item.programSnapshot,
        program_runs: item.programRuns,
        started_at: validIso(item.startedAt),
        ended_at: validIso(item.endedAt),
        student_note: note
      }));
      const result = await client.from('assignment_submissions').insert(rows);
      if (result.error) throw result.error;
      if (await loadStudentWorkspace(client, studentClass)) {
        setView({ name: 'student', message: `Sent ${rows.length} practice run${rows.length === 1 ? '' : 's'} to your coach.`, tone: 'success' });
      }
    } catch (error) {
      setView({ name: 'student', message: errorText(error), tone: 'error' });
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (!client) return;
    const result = await client.auth.signOut();
    if (result.error) setView(current => ({ ...current, message: errorText(result.error), tone: 'error' }));
  }

  async function leaveStudentDevice() {
    localStorage.removeItem(studentContextKey);
    setStudentClass(null);
    await signOut();
  }

  async function copyInvite() {
    if (!currentClass) return;
    const inviteUrl = new URL('./classroom-workspace.html?join=1', window.location.href);
    inviteUrl.hash = `join=${encodeURIComponent(currentClass.join_code || '')}`;
    try {
      await navigator.clipboard.writeText(inviteUrl.href);
      setView({ name: 'teacher', message: 'Student invite link copied. Share it privately.', tone: 'success' });
    } catch {
      setView({ name: 'teacher', message: `Share this class code with students: ${currentClass.join_code || 'Code unavailable'}`, tone: 'info' });
    }
  }

  const selectedAuthMode = view.authMode || authMode;
  const signedIn = Boolean(currentUser);
  const pageTitle = view.name === 'student' && studentClass ? `Hello, ${studentClass.learnerLabel}`
    : view.name === 'teacher' && currentClass ? `Welcome back, ${accountName}`
      : view.name === 'choose-class' ? 'Choose a classroom'
        : view.name === 'create-class' ? 'Create your classroom'
          : view.name === 'setup-error' ? 'Connect your classroom account'
            : view.name === 'error' ? 'We could not load this workspace'
              : selectedAuthMode === 'student' ? 'Join your class'
                : selectedAuthMode === 'sign-up' ? 'Create your educator account'
                  : 'Sign in to your classroom';
  const pageSubtitle = view.name === 'teacher'
    ? 'Your classes, assignments, and coaching work are private to your account.'
    : view.name === 'student'
      ? 'Choose an assignment, practice in the simulator, then send your run to your coach.'
      : view.name === 'choose-class'
        ? 'Select the private classroom you want to manage.'
        : view.name === 'create-class'
          ? 'Keep one group’s assignments, learners, and practice reviews together.'
          : selectedAuthMode === 'student'
            ? 'Use the class code from your teacher and choose a classroom pseudonym.'
            : 'Assign one robotics challenge, review student attempts, and give useful feedback.';

  return (
    <div className="site-shell">
      <header className="topbar">
        <a className="brand" href="./classroom-workspace.html" aria-label="mBot2 Studio classroom home">
          <span className="brand-mark" aria-hidden="true"><BrandIcon /></span>
          <span className="brand-copy">mBot2 Studio<span>CLASSROOM</span></span>
        </a>
        <div className="top-actions">
          {signedIn && <span className="identity"><span className="online-dot" />{studentRoute ? 'Student session' : accountName}</span>}
          {signedIn && <button className="button button-quiet signout" type="button" onClick={signOut}>Sign out</button>}
        </div>
      </header>
      <main className={`page-wrap ${view.name === 'auth' || view.name === 'setup-error' ? 'page-narrow' : ''}`}>
        {view.name === 'loading' ? <LoadingState /> : (
          <>
            <section className="page-heading">
              <div>
                <p className="eyebrow">{view.name === 'student' ? 'STUDENT WORKSPACE' : view.name === 'teacher' ? 'COACHING DASHBOARD' : 'MBOT2 STUDIO · CLASSROOM'}</p>
                <h1>{pageTitle}</h1>
                <p className="lead">{pageSubtitle}</p>
              </div>
              {view.name === 'teacher' && <span className="connected-badge"><span className="online-dot" />Supabase connected</span>}
            </section>
            {view.message && <Notice tone={view.tone || 'info'}>{view.message}</Notice>}

            {view.name === 'setup-error' && <SetupError message={view.message || 'Supabase is not configured.'} onRetry={client ? () => window.location.reload() : undefined} />}
            {view.name === 'error' && <ErrorState message={view.message || 'Something went wrong.'} onRetry={() => {
              if (studentRoute && client && studentClass) void loadStudentWorkspace(client, studentClass);
              else if (currentClass) void openTeacherClass(currentClass.id);
              else if (client && currentUser) void loadTeacherClasses(client, currentUser);
            }} />}
            {view.name === 'auth' && <AuthPanel mode={selectedAuthMode} busy={busy} onModeChange={mode => { setAuthMode(mode); setView({ name: 'auth', authMode: mode }); }} onTeacherSubmit={submitTeacherAuth} onJoinSubmit={joinClass} />}
            {view.name === 'choose-class' && <ClassChooser classes={classes} onOpen={id => void openTeacherClass(id)} />}
            {view.name === 'create-class' && <CreateClassForm busy={busy} onSubmit={createClass} />}
            {view.name === 'teacher' && currentClass && <TeacherDashboard
              accountName={accountName}
              classes={classes}
              currentClass={currentClass}
              assignments={assignments}
              members={members}
              submissions={submissions}
              busy={busy}
              feedbackDrafts={feedbackDrafts}
              onClassChange={id => void openTeacherClass(id)}
              onRefresh={() => void openTeacherClass(currentClass.id)}
              onCopyInvite={() => void copyInvite()}
              onCreateAssignment={createAssignment}
              onToggleAssignment={assignment => void toggleAssignment(assignment)}
              onFeedbackChange={(id, value) => setFeedbackDrafts(current => ({ ...current, [id]: value }))}
              onSaveFeedback={submission => void saveFeedback(submission)}
            />}
            {view.name === 'student' && studentClass && <StudentDashboard
              studentClass={studentClass}
              studentId={currentUser?.id || ''}
              assignments={studentAssignments}
              submissions={studentSubmissions}
              attempts={localPracticeAttempts(currentUser?.id)}
              busy={busy}
              notes={studentNotes}
              onNoteChange={(id, value) => setStudentNotes(current => ({ ...current, [id]: value }))}
              onSubmit={assignment => void submitAttempts(assignment)}
              onLeave={() => void leaveStudentDevice()}
            />}
          </>
        )}
        <footer className="page-footer">Assignments, class lists, and submitted work sync with your Supabase workspace.</footer>
      </main>
    </div>
  );
}

function BrandIcon() {
  return <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 3.5 27 9.8v12.4L16 28.5 5 22.2V9.8L16 3.5Z" stroke="currentColor" strokeWidth="1.7"/><path d="m10 16 4 4 8-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}

function LoadingState() {
  return <section className="loading-card"><span className="spinner" /><div><strong>Loading your classroom</strong><p>Checking your sign-in and loading the latest work from Supabase.</p></div></section>;
}

function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: MessageTone }) {
  return <div className={`notice notice-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</div>;
}

function SetupError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <section className="panel stack"><div className="icon-tile icon-warn">!</div><div><h2>Supabase is not ready</h2><p className="muted">The classroom needs its backend connection before it can sign in or load classes.</p></div><Notice tone="error">{message}</Notice><p className="help">Check the .env.local file and database migrations, then restart the classroom server.</p>{onRetry && <div><button className="button button-primary" type="button" onClick={onRetry}>Retry connection</button></div>}</section>;
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <section className="panel stack"><div className="icon-tile icon-warn">!</div><div><h2>We could not load the latest data</h2><p className="muted">Your account is still signed in. Fix the issue below or try loading the workspace again.</p></div><Notice tone="error">{message}</Notice><div><button className="button button-primary" type="button" onClick={onRetry}>Try again</button></div></section>;
}

function AuthPanel({ mode, busy, onModeChange, onTeacherSubmit, onJoinSubmit }: {
  mode: AuthMode;
  busy: boolean;
  onModeChange: (mode: AuthMode) => void;
  onTeacherSubmit: (event: FormEvent<HTMLFormElement>, mode: Exclude<AuthMode, 'student'>) => void;
  onJoinSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const signup = mode === 'sign-up';
  const joinCode = new URLSearchParams(window.location.hash.slice(1)).get('join')
    || (new URLSearchParams(window.location.search).get('join') !== '1' ? new URLSearchParams(window.location.search).get('join') : '')
    || '';
  return (
    <section className="auth-layout">
      <div className="auth-story">
        <span className="story-kicker">BUILD · TEST · IMPROVE</span>
        <h2>{mode === 'student' ? 'Your next robot breakthrough starts here.' : 'Make every practice run count.'}</h2>
        <p>{mode === 'student' ? 'Join your coach’s classroom, open your challenge, and share what you learned.' : 'A simple coaching loop for robotics teams: clear challenges, thoughtful practice, useful feedback.'}</p>
        <div className="story-points"><span><b>01</b> Pick a challenge</span><span><b>02</b> Program and test</span><span><b>03</b> Improve together</span></div>
      </div>
      <div className="auth-card panel">
        <div className="auth-card-heading"><span className="eyebrow">{mode === 'student' ? 'STUDENT ACCESS' : 'EDUCATOR ACCESS'}</span><h2>{mode === 'student' ? 'Join your class' : signup ? 'Create your account' : 'Welcome back'}</h2><p className="muted">{mode === 'student' ? 'Enter the private code shared by your teacher.' : signup ? 'Start a private classroom for your robotics team.' : 'Sign in to open your classroom workspace.'}</p></div>
        {mode === 'student' ? (
          <form className="form-stack" onSubmit={onJoinSubmit}>
            <label className="field"><span>16-character class code</span><input name="code" required minLength={16} maxLength={16} pattern="[A-Fa-f0-9]{16}" autoComplete="off" placeholder="Enter the class code" defaultValue={joinCode} /></label>
            <label className="field"><span>Classroom name or pseudonym</span><input name="displayName" required maxLength={40} autoComplete="nickname" placeholder="For example, Team Blue 1" /></label>
            <p className="field-hint">For privacy, use a classroom nickname instead of your full name.</p>
            <button className="button button-primary button-wide" type="submit" disabled={busy}>{busy ? 'Joining classroom…' : 'Join classroom'}<ArrowIcon /></button>
          </form>
        ) : (
          <form className="form-stack" onSubmit={event => onTeacherSubmit(event, mode)}>
            {signup && <label className="field"><span>Your registered name</span><input name="displayName" required maxLength={80} autoComplete="name" placeholder="Name shown on your dashboard" /></label>}
            <label className="field"><span>Email address</span><input name="email" type="email" required autoComplete="email" placeholder="you@example.com" /></label>
            <label className="field"><span>Password</span><input name="password" type="password" required minLength={8} autoComplete={signup ? 'new-password' : 'current-password'} placeholder="At least 8 characters" /></label>
            <button className="button button-primary button-wide" type="submit" disabled={busy}>{busy ? signup ? 'Creating account…' : 'Signing in…' : signup ? 'Create educator account' : 'Sign in'}<ArrowIcon /></button>
          </form>
        )}
        {mode !== 'student' && <button className="auth-switch" type="button" onClick={() => onModeChange(signup ? 'sign-in' : 'sign-up')}>{signup ? 'Already have an account? Sign in' : 'New teacher or coach? Create an account'}</button>}
      </div>
    </section>
  );
}

function ClassChooser({ classes, onOpen }: { classes: Classroom[]; onOpen: (id: string) => void }) {
  return <section className="class-choice-grid">{classes.map((item, index) => <article className="class-choice card" key={item.id}>
    <span className={`class-number class-number-${index % 3}`}>{String(index + 1).padStart(2, '0')}</span><div className="class-choice-copy"><span className="badge">{item.grade_label || 'Classroom'}</span><h2>{item.name}</h2><p className="muted">Open assignments, student practice, and coach feedback.</p></div>
    <button className="button button-primary" type="button" onClick={() => onOpen(item.id)}>Open classroom<ArrowIcon /></button>
  </article>)}</section>;
}

function CreateClassForm({ busy, onSubmit }: { busy: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return <section className="panel create-class-card"><div className="icon-tile"><ClassIcon /></div><div><span className="eyebrow">YOUR FIRST CLASS</span><h2>Create your classroom</h2><p className="muted">A private space for your learners, practice assignments, and feedback.</p></div>
    <form className="form-grid" onSubmit={onSubmit}><label className="field"><span>Classroom name</span><input name="name" required maxLength={100} placeholder="For example, Innovation Lab" /></label><label className="field"><span>Grade or group <em>Optional</em></span><input name="gradeLabel" maxLength={80} placeholder="For example, Grade 5" /></label><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create classroom'}<ArrowIcon /></button></form>
  </section>;
}

function TeacherDashboard({ accountName, classes, currentClass, assignments, members, submissions, busy, feedbackDrafts, onClassChange, onRefresh, onCopyInvite, onCreateAssignment, onToggleAssignment, onFeedbackChange, onSaveFeedback }: {
  accountName: string;
  classes: Classroom[];
  currentClass: Classroom;
  assignments: Assignment[];
  members: ClassMember[];
  submissions: Submission[];
  busy: boolean;
  feedbackDrafts: Record<string, string>;
  onClassChange: (id: string) => void;
  onRefresh: () => void;
  onCopyInvite: () => void;
  onCreateAssignment: (event: FormEvent<HTMLFormElement>) => void;
  onToggleAssignment: (assignment: Assignment) => void;
  onFeedbackChange: (id: string, value: string) => void;
  onSaveFeedback: (submission: Submission) => void;
}) {
  const publishedCount = assignments.filter(item => item.status === 'published').length;
  const reviewedCount = submissions.filter(item => item.reviewed_at).length;
  return <div className="dashboard-stack">
    <section className="class-overview panel">
      <div className="overview-copy"><span className="eyebrow">YOUR CLASSROOM</span><h2>{currentClass.name}</h2><p>{currentClass.grade_label || 'Robotics practice group'} <span className="separator-dot">·</span> Welcome, {accountName}</p></div>
      <div className="overview-actions"><label className="field class-switch"><span>Switch classroom</span><select value={currentClass.id} onChange={event => onClassChange(event.target.value)}>{classes.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><button className="icon-button" type="button" onClick={onRefresh} aria-label="Refresh classroom" title="Refresh classroom"><RefreshIcon /></button></div>
    </section>

    <section className="metric-grid" aria-label="Classroom summary">
      <Metric label="Learners" value={members.length} detail="in this classroom" icon={<PeopleIcon />} />
      <Metric label="Assigned" value={publishedCount} detail="active challenges" icon={<TargetIcon />} />
      <Metric label="Practice runs" value={submissions.length} detail="sent to coach" icon={<RunIcon />} />
      <Metric label="Reviewed" value={reviewedCount} detail="with feedback" icon={<CheckIcon />} />
    </section>

    <section className="invite-panel panel">
      <div className="invite-icon"><LinkIcon /></div><div className="invite-copy"><span className="eyebrow">PRIVATE CLASS INVITE</span><h2>Bring your learners in</h2><p className="muted">Share the class link or code with your students. Ask them to use a classroom nickname.</p></div>
      <code className="join-code">{currentClass.join_code || 'Code unavailable'}</code><button className="button button-secondary" type="button" onClick={onCopyInvite}>Copy invite link<CopyIcon /></button>
    </section>

    <section className="content-grid">
      <div className="section-column">
        <SectionTitle eyebrow="PRACTICE CYCLE" title="Assignments and coach review" count={assignments.length} />
        {assignments.length ? <div className="assignment-list">{assignments.map(assignment => {
          const rows = submissions.filter(item => item.assignment_id === assignment.id);
          return <AssignmentReview key={assignment.id} assignment={assignment} submissions={rows} members={members} busy={busy} feedbackDrafts={feedbackDrafts} onToggle={() => onToggleAssignment(assignment)} onFeedbackChange={onFeedbackChange} onSaveFeedback={onSaveFeedback} />;
        })}</div> : <EmptyCard title="No challenges assigned yet" body="Create a challenge below. Students will see it as soon as it is assigned." />}
      </div>

      <aside className="side-column">
        <section className="panel assignment-form-card"><SectionTitle eyebrow="STEP 1" title="Assign a challenge" /><p className="muted">Choose one simulator activity and tell learners what to practice.</p>
          <form className="form-stack" onSubmit={onCreateAssignment}>
            <label className="field"><span>Assignment name</span><input name="title" required maxLength={120} placeholder="Navigate the slalom" /></label>
            <label className="field"><span>Simulator challenge</span><select name="challengeId" required>{challengeNames.map(challenge => <option value={challenge.id} key={challenge.id}>{challenge.id}. {challenge.title}</option>)}</select></label>
            <label className="field"><span>Focus for students <em>Optional</em></span><textarea name="description" maxLength={2000} placeholder="Add a goal, a constraint, or a question…" /></label>
            <label className="field"><span>Due date <em>Optional</em></span><input name="dueAt" type="date" /></label>
            <button className="button button-primary button-wide" type="submit" disabled={busy}>{busy ? 'Saving assignment…' : 'Assign challenge'}<ArrowIcon /></button>
          </form>
        </section>
        <section className="panel roster-card"><SectionTitle eyebrow="YOUR LEARNERS" title="Class roster" count={members.length} />
          {members.length ? <ul className="roster-list">{members.map(member => <li key={member.id}><span className="avatar">{member.display_name.slice(0, 1).toUpperCase()}</span><span className="roster-name">{member.display_name}<small>{member.student_id ? 'Joined with class code' : 'Class learner'}</small></span><span className="roster-status" aria-label="Joined" /></li>)}</ul> : <EmptyCard title="No learners yet" body="Students appear here after they join using the private class code." compact />}
        </section>
        <p className="practice-note"><span><InfoIcon /></span>Scores are practice evidence from the simulator. Use each run and your feedback to choose the student’s next step.</p>
      </aside>
    </section>
  </div>;
}

function AssignmentReview({ assignment, submissions, members, busy, feedbackDrafts, onToggle, onFeedbackChange, onSaveFeedback }: {
  assignment: Assignment;
  submissions: Submission[];
  members: ClassMember[];
  busy: boolean;
  feedbackDrafts: Record<string, string>;
  onToggle: () => void;
  onFeedbackChange: (id: string, value: string) => void;
  onSaveFeedback: (submission: Submission) => void;
}) {
  const challenge = challengeNames.find(item => item.id === assignment.simulator_challenge_id);
  return <article className="assignment-card card">
    <div className="assignment-top"><div className="assignment-labels"><span className={`status-badge ${assignment.status === 'published' ? 'is-published' : 'is-paused'}`}>{assignment.status === 'published' ? 'Assigned' : 'Paused'}</span><span className="challenge-label">{challenge?.title || 'Simulator challenge'}</span></div><button className="button button-small button-outline" type="button" onClick={onToggle} disabled={busy}>{assignment.status === 'published' ? 'Pause' : 'Publish'}</button></div>
    <h3>{assignment.title}</h3>{assignment.description && <p className="muted assignment-description">{assignment.description}</p>}
    <div className="assignment-meta"><span><RunIcon />{submissions.length} practice {submissions.length === 1 ? 'run' : 'runs'}</span>{assignment.due_at && <span>Due {formatDate(assignment.due_at)}</span>}</div>
    {submissions.length > 0 && <div className="review-list">{submissions.map(submission => <ReviewCard key={submission.id} submission={submission} members={members} busy={busy} feedback={feedbackDrafts[submission.id] ?? submission.coach_feedback ?? ''} onFeedbackChange={value => onFeedbackChange(submission.id, value)} onSave={() => onSaveFeedback(submission)} />)}</div>}
  </article>;
}

function ReviewCard({ submission, members, busy, feedback, onFeedbackChange, onSave }: {
  submission: Submission;
  members: ClassMember[];
  busy: boolean;
  feedback: string;
  onFeedbackChange: (value: string) => void;
  onSave: () => void;
}) {
  const learner = members.find(item => item.student_id === submission.student_id)?.display_name || 'Student';
  const hasSnapshot = Array.isArray(submission.program_snapshot) && submission.program_snapshot.length > 0;
  return <section className="review-card">
    <div className="review-heading"><div><strong>{learner}</strong><span>{submission.challenge_title}</span></div><span className={`review-status ${submission.reviewed_at ? 'is-reviewed' : ''}`}>{submission.reviewed_at ? 'Reviewed' : 'Needs review'}</span></div>
    <p className="review-stats">{submission.attempt_status} <span>·</span> {submission.duration_sec ?? '—'} sec <span>·</span> {submission.stars} stars{submission.score == null ? '' : ` · ${submission.score} points`}</p>
    {hasSnapshot ? <details className="program-details"><summary>View mBlock program <span>{submission.program_runs || 0} runs</span></summary><pre>{JSON.stringify(submission.program_snapshot, null, 2)}</pre></details> : <p className="help">This older run does not include a saved program.</p>}
    {submission.student_note && <p className="student-reflection"><strong>Student reflection</strong>{submission.student_note}</p>}
    {submission.coach_feedback && <div className="saved-feedback"><span>YOUR FEEDBACK</span>{submission.coach_feedback}</div>}
    <label className="field feedback-field"><span>{submission.reviewed_at ? 'Update your feedback' : 'Feedback for the student'}</span><textarea maxLength={4000} placeholder="Name one thing that worked and one thing to try next." value={feedback} onChange={event => onFeedbackChange(event.target.value)} /></label>
    <button className="button button-small button-primary" type="button" onClick={onSave} disabled={busy}>{busy ? 'Saving…' : submission.reviewed_at ? 'Update feedback' : 'Save feedback'}<ArrowIcon /></button>
  </section>;
}

function StudentDashboard({ studentClass, studentId, assignments, submissions, attempts, busy, notes, onNoteChange, onSubmit, onLeave }: {
  studentClass: StudentClass;
  studentId: string;
  assignments: Assignment[];
  submissions: Submission[];
  attempts: PracticeAttempt[];
  busy: boolean;
  notes: Record<string, string>;
  onNoteChange: (assignmentId: string, value: string) => void;
  onSubmit: (assignment: Assignment) => void;
  onLeave: () => void;
}) {
  return <div className="student-dashboard">
    <section className="student-intro panel"><div><span className="eyebrow">{studentClass.className}</span><h2>One small improvement at a time.</h2><p className="muted">Open a challenge, run your mBlock program, then send your work to your coach.</p></div><button className="button button-outline" type="button" onClick={onLeave}>Leave this device<ExitIcon /></button></section>
    {assignments.length ? <div className="student-assignment-list">{assignments.map(assignment => {
      const acceptingWork = assignment.status === 'published';
      const challenge = challengeNames.find(item => item.id === assignment.simulator_challenge_id);
      const sent = submissions.filter(item => item.assignment_id === assignment.id);
      const sentIds = new Set(sent.map(item => item.simulator_attempt_id));
      const matchingAttempts = attempts.filter(item => item.assignmentId === assignment.id && Number(item.challengeId) === assignment.simulator_challenge_id && ['completed', 'abandoned', 'interrupted'].includes(item.status) && !sentIds.has(item.id));
      const pending = matchingAttempts.filter(hasProgramEvidence);
      return <article className="student-assignment card" key={assignment.id}>
        <div className="student-assignment-head"><div><span className={`status-badge ${acceptingWork ? 'is-published' : 'is-paused'}`}>{acceptingWork ? 'Assigned' : 'Paused'}</span><h2>{assignment.title}</h2><p className="muted">{challenge?.title || 'Your teacher has not selected a simulator challenge.'}{assignment.due_at ? ` · Due ${formatDate(assignment.due_at)}` : ''}</p></div>
          {acceptingWork && challenge && <a className="button button-primary" href={`./upgrade2.html?challenge=${assignment.simulator_challenge_id}&assignment=${encodeURIComponent(assignment.id)}&student=${encodeURIComponent(studentId)}`} target="_blank" rel="noopener">Open challenge<ArrowIcon /></a>}
        </div>
        {assignment.description && <p className="assignment-description muted">{assignment.description}</p>}
        {acceptingWork && matchingAttempts.some(item => !hasProgramEvidence(item)) && <Notice>This run has no submit-ready program snapshot. Run up to 100 blocks in the simulator, then finish the mission.</Notice>}
        {acceptingWork && pending.length > 0 && <div className="submit-work"><label className="field"><span>What did you test or change? <em>Optional</em></span><textarea maxLength={2000} placeholder="Tell your coach what you tried." value={notes[assignment.id] || ''} onChange={event => onNoteChange(assignment.id, event.target.value)} /></label><button className="button button-primary" type="button" onClick={() => onSubmit(assignment)} disabled={busy}>Send {pending.length} practice {pending.length === 1 ? 'run' : 'runs'} to coach<ArrowIcon /></button></div>}
        {!acceptingWork && <p className="paused-note">This assignment is paused. You can still view work already sent to your coach.</p>}
        {sent.length > 0 && <div className="student-submissions"><h3>Work sent to your coach</h3>{sent.map(item => <div className="student-submission" key={item.id}><div><strong>{item.challenge_title}</strong><p>{item.attempt_status} · {item.duration_sec ?? '—'} sec · {item.stars} stars</p>{item.student_note && <p className="reflection">Your note: {item.student_note}</p>}</div><span className={`review-status ${item.reviewed_at ? 'is-reviewed' : ''}`}>{item.reviewed_at ? 'Coach reviewed' : 'Sent'}</span>{item.coach_feedback && <div className="student-feedback"><span>COACH FEEDBACK</span>{item.coach_feedback}</div>}</div>)}</div>}
      </article>;
    })}</div> : <EmptyCard title="No challenge yet" body="Your teacher has not assigned a challenge. Check back later." />}
  </div>;
}

function Metric({ label, value, detail, icon }: { label: string; value: number; detail: string; icon: ReactNode }) {
  return <article className="metric-card panel"><span className="metric-icon">{icon}</span><div><span className="metric-label">{label}</span><strong>{value}</strong><span className="metric-detail">{detail}</span></div></article>;
}

function SectionTitle({ eyebrow, title, count }: { eyebrow: string; title: string; count?: number }) {
  return <div className="section-title"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div>{count !== undefined && <span className="count-pill">{count}</span>}</div>;
}

function EmptyCard({ title, body, compact = false }: { title: string; body: string; compact?: boolean }) {
  return <div className={`empty-card ${compact ? 'empty-compact' : ''}`}><span className="empty-icon"><TargetIcon /></span><div><strong>{title}</strong><p>{body}</p></div></div>;
}

function ArrowIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 10h11m-4-4 4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
function ClassIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" stroke="currentColor" strokeWidth="1.6"/><path d="M8 10h8M8 14h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>; }
function RefreshIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/><path d="M6.1 9a6.5 6.5 0 0 1 10.8-2L20 12M4 12l3.1 5a6.5 6.5 0 0 0 10.8-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
function PeopleIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM16 4.2a3.5 3.5 0 0 1 0 6.8M18 15h.5a3.5 3.5 0 0 1 3.5 3.5V20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
function TargetIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6"/><circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.6"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>; }
function RunIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 5.5v13l10-6.5-10-6.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg>; }
function CheckIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
function LinkIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.1 0l2-2A5 5 0 0 0 12 3.9l-1.1 1.1M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1l1.1-1.1" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>; }
function CopyIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="8" y="8" width="11" height="12" rx="2" stroke="currentColor" strokeWidth="1.6"/><path d="M16 8V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h1" stroke="currentColor" strokeWidth="1.6"/></svg>; }
function InfoIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6"/><path d="M12 11v5M12 8h.01" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>; }
function ExitIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M8 4H4.5A1.5 1.5 0 0 0 3 5.5v9A1.5 1.5 0 0 0 4.5 16H8m3-3 3-3-3-3m3 3H7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>; }

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date) : value;
}

function validIso(value: string | undefined): string | null {
  return value && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);
