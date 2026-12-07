import { createClient } from '@supabase/supabase-js';
import { buildCompetitionPackRevision, deleteCompetitionPackDraft, FIELD_OBJECT_KINDS, readCompetitionPackDrafts, saveCompetitionPackDraft, validateCompetitionPack } from './competition-packs.js';

const pageLabels = {
  overview: 'Overview',
  classes: 'Classes',
  curriculum: 'Curriculum',
  'competition-packs': 'Competition packs',
  robots: 'Robot catalog',
  reports: 'Reports',
  plan: 'Workspace status'
};

const demoClasses = [
  { id: 'grade7', name: 'Grade 7 · Robotics Lab', grade_label: 'Grade 7', demoLearners: 24, demoAssignments: 4 },
  { id: 'grade8', name: 'Grade 8 · Design Studio', grade_label: 'Grade 8', demoLearners: 19, demoAssignments: 3 },
  { id: 'club', name: 'After-school · Robo Club', grade_label: 'After-school', demoLearners: 12, demoAssignments: 2 }
];

const guestDemoAssignments = [
  { id: 'guest-a1', class_id: 'grade7', title: 'Square Patrol', description: 'Program a square route and revise it after observing the robot.', due_at: null, status: 'published' },
  { id: 'guest-a2', class_id: 'grade7', title: 'Sensor Detective', description: 'Use distance readings to stop before a wall.', due_at: null, status: 'draft' },
  { id: 'guest-a3', class_id: 'grade7', title: 'Obstacle Slalom', description: 'Plan a route through a short obstacle field.', due_at: null, status: 'published' },
  { id: 'guest-a4', class_id: 'grade7', title: 'Robot Reflection', description: 'Explain one test and one design change.', due_at: null, status: 'draft' },
  { id: 'guest-a5', class_id: 'grade8', title: 'Line Tracking Lab', description: 'Tune a route using line sensor observations.', due_at: null, status: 'published' },
  { id: 'guest-a6', class_id: 'grade8', title: 'CAD Chassis Check', description: 'Compare a virtual chassis with robot size limits.', due_at: null, status: 'draft' },
  { id: 'guest-a7', class_id: 'grade8', title: 'Precision Turn', description: 'Measure and improve a 90 degree turn.', due_at: null, status: 'published' },
  { id: 'guest-a8', class_id: 'club', title: 'MakeX Field Test', description: 'Practice a short route on a competition-style field.', due_at: null, status: 'draft' },
  { id: 'guest-a9', class_id: 'club', title: 'Alliance Route', description: 'Plan a cooperative route with two robot teams.', due_at: null, status: 'published' }
];

const guestDemoLearners = demoClasses.flatMap((classItem, classIndex) => Array.from({ length: classItem.demoLearners }, (_value, learnerIndex) => ({
  id: `guest-l${classIndex + 1}-${learnerIndex + 1}`,
  class_id: classItem.id,
  display_name: `Sample Team ${String(learnerIndex + 1).padStart(2, '0')}`,
  student_id: null
})));

const demoSubmissions = [[18, 11, 7], [14, 9, 5], [10, 7, 5]];
const simulatorActivities = [
  { id: 1, title: 'Encoder Straight 50cm' },
  { id: 2, title: 'Reverse Parking Bay' },
  { id: 3, title: '90° Gyro Right Corner' },
  { id: 4, title: 'Left U-Turn Return' },
  { id: 5, title: 'CyberPi Light & Sound' },
  { id: 6, title: 'Repeat Loop Patrol' },
  { id: 7, title: 'Precision 100cm Sprint' },
  { id: 8, title: 'Precision 160cm Mark' },
  { id: 9, title: 'Ultrasonic Wall Stop' },
  { id: 10, title: 'Single Barrier Bypass' },
  { id: 11, title: 'Chicane Slalom' },
  { id: 12, title: 'Autonomous Bumper' },
  { id: 13, title: 'Quad RGB Line Entry' },
  { id: 14, title: 'East Curve Line Tracker' },
  { id: 15, title: 'Full Oval Line Circuit' },
  { id: 16, title: 'Diagonal 45° Vector' },
  { id: 17, title: 'Triangle Waypoint' },
  { id: 18, title: 'Canyon Corridor' },
  { id: 19, title: 'Double Switchback' },
  { id: 20, title: 'mBot2 Grand Finale' },
  { id: 21, title: 'MakeX navigation-grid route practice' },
  { id: 22, title: 'MakeX object-to-zone practice' },
  { id: 23, title: 'MakeX positioning-to-storage practice' },
  { id: 24, title: 'MakeX cross-field route practice' },
  { id: 25, title: 'MakeX central-zone route practice' },
  { id: 26, title: 'MakeX object-to-center practice' }
];
const simulatorActivityLearningDetails = {
  1: ['Motion', 'Drive mBot2 forward 50 cm onto the target pad.', 'Practice measured movement and stopping at a target.'],
  2: ['Motion', 'Reverse 50 cm into the charging zone.', 'Practice backward movement and encoder distance.'],
  3: ['Motion', 'Drive east, turn right 90 degrees, then drive south.', 'Combine straight movement with a measured turn.'],
  4: ['Motion', 'Loop around the lane and return to the south bay.', 'Plan a repeatable route with two turns.'],
  5: ['CyberPi', 'Set the LEDs green, play a tone, and reach the pad.', 'Coordinate robot movement with CyberPi output.'],
  6: ['Motion', 'Use a repeat loop to reach the eastern beacon.', 'Use a loop to shorten a repeated movement sequence.'],
  7: ['Motion', 'Stop accurately at the 100 cm ruler mark.', 'Compare commanded distance with observed stopping position.'],
  8: ['Motion', 'Travel 160 cm along the metric track without overshooting.', 'Break a long movement into measurable steps.'],
  9: ['Ultrasonic 2', 'Approach the barrier and stop before touching it.', 'Use a distance reading to control a safe stop.'],
  10: ['Ultrasonic 2', 'Navigate around the center obstacle to reach the target.', 'Plan a route around an obstacle using turns.'],
  11: ['Ultrasonic 2', 'Weave through two staggered barriers in the maze.', 'Plan a sequence through changing obstacle positions.'],
  12: ['Ultrasonic 2', 'Use a distance condition in a repeating obstacle-avoidance program.', 'Combine sensor conditions with a forever loop.'],
  13: ['Quad RGB', 'Follow the north straightaway to the red node.', 'Observe line sensor behavior on a straight track.'],
  14: ['Quad RGB', 'Track the curve around to the green checkpoint.', 'Tune line following through a curved section.'],
  15: ['Quad RGB', 'Follow the full oval track to the blue marker.', 'Build a continuous line-following routine.'],
  16: ['Motion', 'Turn 45 degrees and travel diagonally to the target.', 'Relate turn angle to a diagonal route.'],
  17: ['Motion', 'Trace two legs of a triangular route.', 'Plan waypoints using geometric turn angles.'],
  18: ['Ultrasonic 2', 'Drive through a narrow corridor without contacting its walls.', 'Reason about robot clearance in a constrained path.'],
  19: ['Ultrasonic 2', 'Navigate two switchbacks through the maze gates.', 'Break a multi-turn route into testable segments.'],
  20: ['Integrated challenge', 'Combine distance sensing, LED signaling, and precision turns.', 'Integrate multiple blocks and sensors in one solution.'],
  21: ['MakeX practice', 'Drive a route to the navigation-grid target.', 'Practice autonomous navigation and alignment.'],
  22: ['MakeX practice', 'Move a field object into the target zone.', 'Practice object pushing and target-zone entry.'],
  23: ['MakeX practice', 'Position a field object in a marked storage area.', 'Practice object positioning near a boundary.'],
  24: ['MakeX practice', 'Plan a route across two field sections.', 'Practice a route with a controlled boundary crossing.'],
  25: ['MakeX practice', 'Travel from a corner start toward a central field target.', 'Practice a longer route with a central waypoint.'],
  26: ['MakeX practice', 'Move a field object toward the central target.', 'Practice object transport and route planning.']
};
simulatorActivities.forEach(activity => {
  const [category, objective, learningFocus] = simulatorActivityLearningDetails[activity.id];
  Object.assign(activity, { category, objective, learningFocus });
});

function getCompetitionPackPracticeError(challengeIdValue, pack) {
  const challengeId = Number(challengeIdValue);
  if (!Number.isInteger(challengeId) || challengeId < 21 || challengeId > 26) {
    return 'Competition packs require a MakeX mission (21–26).';
  }
  const field = pack?.field || {};
  const width = Number(field.widthMm);
  const depth = Number(field.depthMm);
  const squareField = Number.isFinite(width) && Number.isFinite(depth) && width > 0 && depth > 0
    && Math.abs(width - depth) / Math.max(width, depth) <= 0.005;
  return squareField ? '' : 'Pack-based obstacle and zone practice currently supports square fields only.';
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
let supabase = null;
let clientConfigError = '';
if (supabaseUrl && supabaseKey) {
  try {
    const parsedUrl = new URL(supabaseUrl);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.hostname !== 'localhost' && parsedUrl.hostname !== '127.0.0.1') {
      throw new Error('Use an HTTPS Supabase project URL.');
    }
    supabase = createClient(parsedUrl.toString(), supabaseKey);
  } catch (error) {
    clientConfigError = error.message || 'Check the Supabase project URL and public key.';
  }
}
const isConfigured = Boolean(supabase);

const pages = [...document.querySelectorAll('.page')];
const navItems = [...document.querySelectorAll('.nav-item[data-page]')];
const breadcrumb = document.getElementById('breadcrumb');
const toast = document.getElementById('toast');
const authGate = document.getElementById('auth-gate');
const workspace = document.getElementById('workspace-content');
const workspacePicker = document.getElementById('workspace-picker');
const workspacePickerList = document.getElementById('workspace-picker-list');
const authForm = document.getElementById('auth-form');
const authError = document.getElementById('auth-error');
const authModeToggle = document.getElementById('auth-mode-toggle');
const studentJoin = document.getElementById('student-join');
const studentJoinForm = document.getElementById('student-join-form');
const studentJoinError = document.getElementById('student-join-error');
const studentJoinCode = document.getElementById('student-join-code');
const studentJoinName = document.getElementById('student-join-name');
const studentJoinSuccess = document.getElementById('student-join-success');
const studentAssignmentArea = document.getElementById('student-assignment-area');
const studentClassName = document.getElementById('student-class-name');
const studentAssignmentList = document.getElementById('student-assignment-list');
const accountAction = document.getElementById('account-action');
const guestDemoButton = document.getElementById('try-guest-demo');
const guestDemoNote = document.getElementById('guest-demo-note');
const classSelect = document.getElementById('class-select');
const classCards = document.getElementById('class-cards');
const assignmentActivitySelect = document.getElementById('assignment-simulator-challenge');
const assignmentCompetitionPackSelect = document.getElementById('assignment-competition-pack');
const curriculumSearch = document.getElementById('curriculum-search');
const curriculumCategory = document.getElementById('curriculum-category');
const curriculumActivities = document.getElementById('curriculum-activities');
const inviteClassSelect = document.getElementById('invite-class');
const inviteLinkPanel = document.getElementById('invite-link-panel');
const inviteJoinLink = document.getElementById('invite-join-link');
const inviteLinkStatus = document.getElementById('invite-link-status');
const inviteLinkError = document.getElementById('invite-link-error');
const inviteCopyButton = document.getElementById('invite-copy-button');
const assignmentSubmitButton = document.querySelector('#assignment-form button[type="submit"]');
const submissionReviewDialog = document.getElementById('submission-review-dialog');
const submissionReviewTitle = document.getElementById('submission-review-title');
const submissionReviewList = document.getElementById('submission-review-list');
const joinLinkParams = new URLSearchParams(window.location.hash.slice(1));
const studentJoinRoute = new URLSearchParams(window.location.search).has('join') || joinLinkParams.has('join');
const PRACTICE_ATTEMPTS_KEY = 'mbot2_practice_attempts_v1';
const ASSIGNED_PACK_CACHE_KEY = 'mbot2_assignment_competition_packs_v1';
const STUDENT_CLASS_CONTEXT_KEY = 'mbot2_student_class_context_v1';
let toastTimer;
let authMode = 'sign-in';
let currentUser = null;
let authViewRequest = 0;
let workspaceLoadWarning = '';
let guestMode = false;
let guestCompetitionPackDrafts = [];
let classes = [...demoClasses];
let assignments = [];
let learners = [];
let assignmentSubmissions = [];
let assignmentTextSubmissions = [];
let publishedStudentAssignments = [];
let studentSubmissions = [];
let studentTextSubmissions = [];
let studentClassId = null;
let studentClassLabel = '';
let selectedClassId = 'grade7';
let activeReviewAssignmentId = null;
let editingAssignmentId = null;
let editingClassId = null;

function showToast(message, isError = false) {
  toast.textContent = message;
  toast.classList.toggle('toast-error', isError);
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 4200);
}

function showError(message) {
  showToast(message, true);
}

function setGuestIdentity() {
  document.querySelector('.profile-name').textContent = 'Guest educator';
  document.querySelector('.profile-role').textContent = 'Guest preview · sample data only';
  document.querySelector('.avatar').textContent = 'G';
  document.getElementById('overview-title').textContent = 'Guest workspace';
}

function showPage(name) {
  if (!pageLabels[name]) return;
  pages.forEach(page => {
    const active = page.id === `page-${name}`;
    page.classList.toggle('active', active);
    page.setAttribute('aria-hidden', String(!active));
  });
  navItems.forEach(item => {
    if (item.dataset.page === name) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
  breadcrumb.textContent = pageLabels[name];
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openDialog(id) {
  const dialog = document.getElementById(id);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else showToast('This browser does not support the prototype dialog.');
}

function updateStat(name, value) {
  document.querySelectorAll(`[data-stat="${name}"]`).forEach(node => {
    node.textContent = value;
  });
}

function updateDemoClass() {
  const classIndex = Math.max(0, demoClasses.findIndex(item => item.id === classSelect.value));
  const active = classes.find(item => item.id === classSelect.value) || demoClasses[classIndex];
  const activeCount = [18, 14, 10][classIndex];
  updateStat('learners', String(active.demoLearners));
  updateStat('active', String(activeCount));
  updateStat('activeRate', `${Math.round(activeCount / active.demoLearners * 100)}%`);
  const assignmentCount = guestMode
    ? assignments.filter(item => item.class_id === active.id).length
    : active.demoAssignments;
  updateStat('assignments', String(assignmentCount));
  updateStat('mastery', ['76%', '68%', '82%'][classIndex]);
  document.querySelectorAll('.active-class-name').forEach(node => {
    node.textContent = active.name;
  });
  document.querySelectorAll('[data-submitted]').forEach(node => {
    node.textContent = `${demoSubmissions[classIndex][Number(node.dataset.submitted)]} / ${active.demoLearners}`;
  });
}

function formatDueDate(value) {
  if (!value) return 'Not set';
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short'
  });
}

function appendTextCell(row, text, className) {
  const cell = document.createElement('td');
  if (className) {
    const label = document.createElement('div');
    label.className = className;
    label.textContent = text;
    cell.append(label);
  } else {
    cell.textContent = text;
  }
  row.append(cell);
  return cell;
}

function populateSimulatorActivities() {
  if (!assignmentActivitySelect) return;
  const options = simulatorActivities.map(activity => {
    const option = document.createElement('option');
    option.value = String(activity.id);
    option.textContent = `${activity.id}. ${activity.title}`;
    return option;
  });
  assignmentActivitySelect.replaceChildren(
    new Option('No simulator activity', ''),
    ...options
  );
  if (curriculumCategory) {
    const categories = [...new Set(simulatorActivities.map(activity => activity.category))];
    curriculumCategory.replaceChildren(
      new Option('All activity groups', 'all'),
      ...categories.map(category => new Option(category, category))
    );
  }
  renderCurriculumLibrary();
}

function renderCurriculumLibrary() {
  if (!curriculumActivities) return;
  const query = (curriculumSearch?.value || '').trim().toLocaleLowerCase();
  const category = curriculumCategory?.value || 'all';
  const filtered = simulatorActivities.filter(activity => {
    if (category !== 'all' && activity.category !== category) return false;
    const searchableText = `${activity.title} ${activity.category} ${activity.objective} ${activity.learningFocus}`.toLocaleLowerCase();
    return !query || searchableText.includes(query);
  });
  curriculumActivities.replaceChildren();
  document.getElementById('curriculum-result-count').textContent = `${filtered.length} of ${simulatorActivities.length} simulator activities`;
  document.getElementById('curriculum-empty').hidden = filtered.length > 0;

  filtered.forEach(activity => {
    const card = document.createElement('article');
    card.className = 'card curriculum-activity-card';
    const meta = document.createElement('div');
    meta.className = 'curriculum-activity-meta';
    const missionNumber = document.createElement('span');
    missionNumber.textContent = `Mission ${String(activity.id).padStart(2, '0')}`;
    const group = document.createElement('span');
    group.className = 'curriculum-category-pill';
    group.textContent = activity.category;
    meta.append(missionNumber, group);
    const title = document.createElement('h2');
    title.textContent = activity.title;
    const objective = document.createElement('p');
    objective.textContent = activity.objective;
    const focus = document.createElement('p');
    focus.className = 'field-hint';
    focus.textContent = `Practice focus: ${activity.learningFocus}`;
    const actions = document.createElement('div');
    actions.className = 'curriculum-activity-actions';
    const preview = document.createElement('a');
    preview.className = 'button button-small';
    const previewUrl = new URL('./upgrade2.html', window.location.href);
    previewUrl.searchParams.set('challenge', String(activity.id));
    preview.href = previewUrl.toString();
    preview.target = '_blank';
    preview.rel = 'noopener';
    preview.textContent = 'Preview mission';
    const assign = document.createElement('button');
    assign.type = 'button';
    assign.className = 'button button-primary button-small';
    assign.dataset.curriculumAssign = String(activity.id);
    assign.textContent = 'Assign to class';
    actions.append(preview, assign);
    card.append(meta, title, objective, focus, actions);
    curriculumActivities.append(card);
  });
}

function openActivityAssignment(activityId) {
  const activity = simulatorActivities.find(item => item.id === Number(activityId));
  if (!activity) return;
  if (supabase && currentUser && classes.length === 0) {
    showToast('Create a class before assigning a simulator activity.');
    openDialog('class-dialog');
    return;
  }
  const form = document.getElementById('assignment-form');
  resetAssignmentEditor();
  document.getElementById('assignment-name').value = activity.title;
  document.getElementById('assignment-description').value = `${activity.objective}\n\nAsk learners to describe one change they made after observing a run.`;
  document.getElementById('assignment-class').value = selectedClassId || classes[0]?.id || '';
  assignmentActivitySelect.value = String(activity.id);
  assignmentCompetitionPackSelect.value = '';
  editingAssignmentId = null;
  document.getElementById('assignment-dialog-title').textContent = 'Create assignment';
  assignmentSubmitButton.textContent = guestMode ? 'Add temporary assignment' : supabase && currentUser ? 'Save assignment draft' : 'Add to demo view';
  openDialog('assignment-dialog');
}

function resetAssignmentEditor() {
  editingAssignmentId = null;
  const form = document.getElementById('assignment-form');
  form.reset();
  form.elements.class.disabled = false;
  form.elements.simulatorChallengeId.disabled = false;
  form.elements.competitionPackReviewRequestId.disabled = false;
  if (selectedClassId) document.getElementById('assignment-class').value = selectedClassId;
  document.getElementById('assignment-dialog-title').textContent = 'Create assignment';
  assignmentSubmitButton.textContent = guestMode ? 'Add temporary assignment' : supabase && currentUser ? 'Save assignment draft' : 'Add to demo view';
}

function openAssignmentEditor(assignmentId) {
  const assignment = assignments.find(item => item.id === assignmentId);
  if (!assignment) return;
  const form = document.getElementById('assignment-form');
  form.reset();
  form.elements.class.disabled = false;
  form.elements.simulatorChallengeId.disabled = false;
  form.elements.competitionPackReviewRequestId.disabled = false;
  editingAssignmentId = assignment.id;
  document.getElementById('assignment-name').value = assignment.title || '';
  document.getElementById('assignment-description').value = assignment.description || '';
  form.elements.class.value = assignment.class_id;
  form.elements.due.value = assignment.due_at || '';
  assignmentActivitySelect.value = assignment.simulator_challenge_id ? String(assignment.simulator_challenge_id) : '';
  assignmentCompetitionPackSelect.value = assignment.competition_pack_review_request_id || '';
  const hasSubmissions = assignmentSubmissions.some(item => item.assignment_id === assignment.id);
  const lockMission = assignment.status === 'published' || hasSubmissions;
  form.elements.class.disabled = true;
  form.elements.simulatorChallengeId.disabled = lockMission;
  form.elements.competitionPackReviewRequestId.disabled = lockMission;
  document.getElementById('assignment-dialog-title').textContent = 'Edit assignment';
  assignmentSubmitButton.textContent = 'Save changes';
  openDialog('assignment-dialog');
}

function populateCompetitionPackAssignmentOptions() {
  if (!assignmentCompetitionPackSelect) return;
  const approvedPacks = competitionPackReviewRequests
    .filter(request => request.status === 'approved' && request.teacher_id === currentUser?.id)
    .map(request => {
      const option = new Option(
        `${request.pack_snapshot?.name || 'Competition pack'} · ${request.pack_snapshot?.season || 'Season'} · Revision ${request.pack_revision}`,
        request.id
      );
      return option;
    });
  assignmentCompetitionPackSelect.replaceChildren(new Option('No competition pack', ''), ...approvedPacks);
}

function renderAssignments() {
  const tbody = document.getElementById('assignment-rows');
  tbody.replaceChildren();

  const visibleAssignments = selectedClassId
    ? assignments.filter(item => item.class_id === selectedClassId)
    : assignments;

  if (visibleAssignments.length === 0) {
    const row = document.createElement('tr');
    const cell = appendTextCell(row, 'No assignments in this class yet.');
    cell.colSpan = 5;
    tbody.append(row);
    updateWorkspaceStatus();
    return;
  }

  const classNames = new Map(classes.map(item => [item.id, item.name]));

  visibleAssignments.forEach(assignment => {
    const row = document.createElement('tr');
    const titleCell = appendTextCell(row, assignment.title, 'table-title');
    const meta = document.createElement('div');
    meta.className = 'table-meta';
    const pack = assignment.competition_pack_snapshot;
    meta.textContent = [
      assignment.description || 'Teacher-created assignment',
      pack ? `Approved competition pack: ${pack.name} · Revision ${pack.revision}` : ''
    ].filter(Boolean).join(' · ');
    titleCell.append(meta);
    appendTextCell(row, classNames.get(assignment.class_id) ?? 'Class');
    appendTextCell(row, formatDueDate(assignment.due_at));
    const submissions = assignmentSubmissions.filter(item => item.assignment_id === assignment.id);
    const writtenSubmissions = assignmentTextSubmissions.filter(item => item.assignment_id === assignment.id);
    appendTextCell(row, `${submissions.length} simulator · ${writtenSubmissions.length} written`);
    const statusCell = document.createElement('td');
    const status = document.createElement('span');
    status.className = `status-pill ${assignment.status === 'draft' ? 'draft' : ''}`;
    status.textContent = assignment.status === 'published' ? 'Published' : 'Draft';
    const statusGroup = document.createElement('div');
    statusGroup.className = 'assignment-status';
    const publishButton = document.createElement('button');
    publishButton.type = 'button';
    publishButton.className = 'button button-small';
    publishButton.dataset.assignmentAction = 'toggle-status';
    publishButton.dataset.assignmentId = assignment.id;
    publishButton.textContent = assignment.status === 'published' ? 'Unpublish' : 'Publish';
    statusGroup.append(status, publishButton);
    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'button button-small';
    editButton.dataset.assignmentAction = 'edit';
    editButton.dataset.assignmentId = assignment.id;
    editButton.textContent = 'Edit';
    statusGroup.append(editButton);
    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'button button-small button-danger';
    deleteButton.dataset.assignmentAction = 'delete';
    deleteButton.dataset.assignmentId = assignment.id;
    deleteButton.textContent = 'Delete';
    statusGroup.append(deleteButton);
    if (submissions.length || writtenSubmissions.length) {
      const reviewButton = document.createElement('button');
      reviewButton.type = 'button';
      reviewButton.className = 'button button-small';
      reviewButton.dataset.assignmentAction = 'review-submissions';
      reviewButton.dataset.assignmentId = assignment.id;
      reviewButton.textContent = `Review work (${submissions.length + writtenSubmissions.length})`;
      statusGroup.append(reviewButton);
    }
    statusCell.append(statusGroup);
    row.append(statusCell);
    tbody.append(row);
  });
  updateWorkspaceStatus();
}

function openSubmissionReview(assignmentId) {
  const assignment = assignments.find(item => item.id === assignmentId);
  if (!assignment || !submissionReviewDialog) return;
  activeReviewAssignmentId = assignmentId;
  submissionReviewTitle.textContent = `Student work · ${assignment.title}`;
  renderSubmissionReviewList();
  submissionReviewDialog.showModal();
}

function renderSubmissionReviewList() {
  if (!submissionReviewList) return;
  submissionReviewList.replaceChildren();
  const submissions = assignmentSubmissions
    .filter(item => item.assignment_id === activeReviewAssignmentId)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const writtenSubmissions = assignmentTextSubmissions
    .filter(item => item.assignment_id === activeReviewAssignmentId)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  if (!submissions.length && !writtenSubmissions.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-note';
    empty.textContent = 'No student work has been submitted for this assignment yet.';
    submissionReviewList.append(empty);
    return;
  }

  submissions.forEach(submission => {
    const card = document.createElement('article');
    card.className = 'card card-pad submission-review-card';
    const learner = learners.find(item => item.student_id === submission.student_id);
    const heading = document.createElement('h3');
    heading.textContent = learner?.display_name || 'Student';
    const status = document.createElement('p');
    status.className = 'table-meta';
    const attemptDate = new Date(submission.created_at);
    const dateText = Number.isNaN(attemptDate.valueOf()) ? 'Date unavailable' : attemptDate.toLocaleString();
    const duration = Number.isInteger(submission.duration_sec) ? `${submission.duration_sec} sec` : 'Duration not recorded';
    status.textContent = `${submission.challenge_title} · ${submission.attempt_status} · ${duration} · ${submission.stars} simulator stars · ${dateText}`;
    card.append(heading, status);

    if (submission.score !== null) {
      const score = document.createElement('p');
      score.textContent = `Student-submitted simulator score: ${submission.score}. Verify against event rules before using it as an official result.`;
      card.append(score);
    }
    if (Number.isInteger(submission.competition_pack_score)) {
      const packScore = document.createElement('p');
      packScore.textContent = `Student-submitted assigned-pack robot-entry practice: ${submission.competition_pack_score} points. This records robot entry only; object placement and manual scoring are not simulated.`;
      card.append(packScore);
      const events = Array.isArray(submission.competition_pack_score_events) ? submission.competition_pack_score_events : [];
      if (events.length) {
        const eventList = document.createElement('ul');
        eventList.className = 'field-hint';
        events.slice(0, 20).forEach(event => {
          const line = document.createElement('li');
          line.textContent = `${String(event.zoneName || 'Scoring zone')}: ${String(event.action || 'Zone event')} (+${Number.isInteger(event.points) ? event.points : 0})`;
          eventList.append(line);
        });
        card.append(eventList);
      }
    }
    const robotInspection = renderRobotInspectionSummary(submission.robot_inspection);
    if (robotInspection) card.append(robotInspection);
    const studentNote = document.createElement('p');
    studentNote.textContent = submission.student_note || 'No reflection note submitted.';
    card.append(studentNote);

    const feedbackLabel = document.createElement('label');
    feedbackLabel.className = 'field';
    feedbackLabel.append(document.createTextNode('Coach feedback'));
    const feedbackInput = document.createElement('textarea');
    feedbackInput.name = 'coachFeedback';
    feedbackInput.rows = 3;
    feedbackInput.maxLength = 4000;
    feedbackInput.value = submission.coach_feedback || '';
    feedbackLabel.append(feedbackInput);
    const saveButton = document.createElement('button');
    saveButton.type = 'button';
    saveButton.className = 'button button-primary button-small';
    saveButton.textContent = submission.reviewed_at ? 'Update feedback' : 'Save feedback & mark reviewed';
    saveButton.addEventListener('click', () => saveSubmissionFeedback(submission, feedbackInput, saveButton));
    const reviewMeta = document.createElement('p');
    reviewMeta.className = 'field-hint';
    reviewMeta.textContent = submission.reviewed_at
      ? `Reviewed ${new Date(submission.reviewed_at).toLocaleString()}`
      : 'Not reviewed yet';
    card.append(feedbackLabel, saveButton, reviewMeta);
    submissionReviewList.append(card);
  });

  writtenSubmissions.forEach(submission => {
    const card = document.createElement('article');
    card.className = 'card card-pad submission-review-card';
    const learner = learners.find(item => item.student_id === submission.student_id);
    const heading = document.createElement('h3');
    heading.textContent = learner?.display_name || 'Student';
    const status = document.createElement('p');
    status.className = 'table-meta';
    const submittedAt = new Date(submission.created_at);
    status.textContent = `Written assignment · ${Number.isNaN(submittedAt.valueOf()) ? 'Date unavailable' : submittedAt.toLocaleString()}`;
    const response = document.createElement('p');
    response.textContent = submission.response_text;
    const feedbackLabel = document.createElement('label');
    feedbackLabel.className = 'field';
    feedbackLabel.append(document.createTextNode('Coach feedback'));
    const feedbackInput = document.createElement('textarea');
    feedbackInput.name = 'coachFeedback';
    feedbackInput.rows = 3;
    feedbackInput.maxLength = 4000;
    feedbackInput.value = submission.coach_feedback || '';
    feedbackLabel.append(feedbackInput);
    const saveButton = document.createElement('button');
    saveButton.type = 'button';
    saveButton.className = 'button button-primary button-small';
    saveButton.textContent = submission.reviewed_at ? 'Update feedback' : 'Save feedback & mark reviewed';
    saveButton.addEventListener('click', () => saveWrittenSubmissionFeedback(submission, feedbackInput, saveButton));
    const reviewMeta = document.createElement('p');
    reviewMeta.className = 'field-hint';
    reviewMeta.textContent = submission.reviewed_at
      ? `Reviewed ${new Date(submission.reviewed_at).toLocaleString()}`
      : 'Not reviewed yet';
    card.append(heading, status, response, feedbackLabel, saveButton, reviewMeta);
    submissionReviewList.append(card);
  });
}

async function saveWrittenSubmissionFeedback(submission, feedbackInput, button) {
  if (!supabase || !currentUser) {
    showError('Sign in to the teacher or coach account for this class to review student work.');
    return;
  }
  button.disabled = true;
  try {
    const { data, error } = await supabase.from('assignment_text_submissions').update({
      coach_feedback: feedbackInput.value.trim(),
      reviewed_at: new Date().toISOString(),
      reviewed_by: currentUser.id
    }).eq('id', submission.id)
      .select('id,assignment_id,student_id,response_text,coach_feedback,reviewed_at,reviewed_by,created_at')
      .single();
    if (error) throw error;
    assignmentTextSubmissions = assignmentTextSubmissions.map(item => item.id === data.id ? data : item);
    renderSubmissionReviewList();
    renderAssignments();
    showToast('Coach feedback saved for this student work.');
  } catch (error) {
    showError(`Could not save coach feedback: ${error.message}`);
    button.disabled = false;
  }
}

async function saveSubmissionFeedback(submission, feedbackInput, button) {
  if (!supabase || !currentUser) {
    showError('Sign in to the teacher or coach account for this class to review attempts.');
    return;
  }
  button.disabled = true;
  try {
    const { data, error } = await supabase.from('assignment_submissions').update({
      coach_feedback: feedbackInput.value.trim(),
      reviewed_at: new Date().toISOString(),
      reviewed_by: currentUser.id
    }).eq('id', submission.id).select('id,assignment_id,student_id,simulator_attempt_id,challenge_id,challenge_title,attempt_status,duration_sec,stars,score,competition_pack_score,competition_pack_score_events,robot_inspection,started_at,ended_at,student_note,coach_feedback,reviewed_at,reviewed_by,created_at').single();
    if (error) throw error;
    assignmentSubmissions = assignmentSubmissions.map(item => item.id === data.id ? data : item);
    renderSubmissionReviewList();
    renderAssignments();
    renderPracticeReport();
    showToast('Feedback saved for this student attempt.');
  } catch (error) {
    showError(`Could not save coach feedback: ${error.message}`);
    button.disabled = false;
  }
}

function renderLearners() {
  const tbody = document.getElementById('learner-rows');
  tbody.replaceChildren();

  const visibleLearners = selectedClassId
    ? learners.filter(item => item.class_id === selectedClassId)
    : learners;

  if (visibleLearners.length === 0) {
    const row = document.createElement('tr');
    const cell = appendTextCell(row, 'No learner labels yet. Add pseudonymous labels for your classroom.');
    cell.colSpan = 5;
    tbody.append(row);
    updateWorkspaceStatus();
    return;
  }

  visibleLearners.forEach(learner => {
    const row = document.createElement('tr');
    const nameCell = appendTextCell(row, learner.display_name, 'table-title');
    const metadata = document.createElement('div');
    metadata.className = 'table-meta';
    metadata.textContent = learner.student_id ? 'Student joined with class code' : 'Teacher-added pseudonymous label';
    nameCell.append(metadata);

    const classAssignments = assignments.filter(item => item.class_id === learner.class_id);
    const learnerSubmissions = learner.student_id
      ? assignmentSubmissions
          .filter(item => item.student_id === learner.student_id
            && assignments.some(assignment => assignment.id === item.assignment_id && assignment.class_id === learner.class_id))
          .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      : [];
    const evidencedAssignmentCount = new Set(learnerSubmissions.map(item => item.assignment_id)).size;
    const assignmentEvidence = appendTextCell(row, guestMode
      ? 'Sample workspace'
      : !learner.student_id ? 'Not joined yet' : `${evidencedAssignmentCount} / ${classAssignments.length}`);
    assignmentEvidence.title = guestMode
      ? 'Guest preview contains no student submission records.'
      : 'Class assignments with at least one submitted attempt.';

    const latest = learnerSubmissions[0];
    const latestDate = latest ? new Date(latest.created_at) : null;
    const latestActivity = latest
      ? `${latest.challenge_title} · ${Number.isNaN(latestDate.valueOf()) ? 'Date unavailable' : latestDate.toLocaleDateString()}`
      : guestMode ? 'Sample data only' : learner.student_id ? 'No attempts submitted' : 'Awaiting class-code join';
    appendTextCell(row, latestActivity);
    appendTextCell(row, latest
      ? `${latest.attempt_status} · ${Number.isInteger(latest.stars) ? latest.stars : 0} stars`
      : guestMode ? 'No live evidence' : 'No submitted evidence');

    const statusCell = document.createElement('td');
    const status = document.createElement('span');
    status.className = `status-pill ${latest?.reviewed_at ? 'ready' : latest ? 'review' : 'planned'}`;
    status.textContent = latest?.reviewed_at ? 'Reviewed' : latest ? 'Awaiting review' : guestMode ? 'Demo' : 'No attempt';
    statusCell.append(status);
    row.append(statusCell);
    tbody.append(row);
  });
  updateWorkspaceStatus();
}

function renderClassCards() {
  const container = document.getElementById('class-cards');
  container.replaceChildren();

  if (classes.length === 0) {
    const note = document.createElement('p');
    note.className = 'empty-note';
    note.textContent = currentUser
      ? `No classes are visible to this login (${currentUser.email || 'signed-in account'}). Classes and assignments are private to their creator. If you expected previous work, sign out and use the same teacher account that created it.`
      : 'Create a class to get started. Classes are private to your teacher account.';
    container.append(note);
    return;
  }

  const learnerCounts = new Map();
  learners.forEach(item => {
    learnerCounts.set(item.class_id, (learnerCounts.get(item.class_id) || 0) + 1);
  });
  const assignmentCounts = new Map();
  assignments.forEach(item => {
    assignmentCounts.set(item.class_id, (assignmentCounts.get(item.class_id) || 0) + 1);
  });

  classes.forEach((classItem, index) => {
    const card = document.createElement('article');
    card.className = 'card class-card';
    const top = document.createElement('div');
    top.className = 'class-card-top';
    const symbol = document.createElement('span');
    symbol.className = 'class-symbol';
    symbol.setAttribute('aria-hidden', 'true');
    symbol.textContent = ['♧', '⌘', '✦'][index % 3];
    const status = document.createElement('span');
    status.className = 'status-pill ready';
    status.textContent = guestMode ? 'Sample class' : 'Private class';
    top.append(symbol, status);
    const heading = document.createElement('h3');
    heading.textContent = classItem.name;
    const detail = document.createElement('p');
    detail.textContent = classItem.grade_label || 'Teacher-managed class';
    const foot = document.createElement('div');
    foot.className = 'class-card-foot';
    const learnerCount = document.createElement('span');
    const assignmentCount = document.createElement('span');
    learnerCount.textContent = guestMode
      ? `${classItem.demoLearners} sample learners`
      : `${learnerCounts.get(classItem.id) || 0} learner labels`;
    assignmentCount.textContent = `${assignmentCounts.get(classItem.id) || 0} assignments`;
    foot.append(learnerCount, assignmentCount);
    card.append(top, heading, detail, foot);
    const cardActions = document.createElement('div');
    cardActions.className = 'class-card-actions';
    const editClassButton = document.createElement('button');
    editClassButton.type = 'button';
    editClassButton.className = 'button button-small';
    editClassButton.dataset.classAction = 'edit';
    editClassButton.dataset.classId = classItem.id;
    editClassButton.textContent = 'Edit class details';
    cardActions.append(editClassButton);
    card.append(cardActions);
    if (classItem.join_code) {
      const joinPanel = document.createElement('div');
      joinPanel.className = 'join-code-panel';
      const codeLabel = document.createElement('span');
      codeLabel.className = 'join-code-label';
      codeLabel.textContent = 'Student join code';
      const code = document.createElement('code');
      code.className = 'join-code-value';
      code.textContent = classItem.join_code;
      const actions = document.createElement('div');
      actions.className = 'join-code-actions';
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.className = 'button button-small';
      copyButton.dataset.joinAction = 'copy';
      copyButton.dataset.classId = classItem.id;
      copyButton.textContent = 'Copy join link';
      const rotateButton = document.createElement('button');
      rotateButton.type = 'button';
      rotateButton.className = 'button button-small';
      rotateButton.dataset.joinAction = 'rotate';
      rotateButton.dataset.classId = classItem.id;
      rotateButton.textContent = 'Rotate code';
      actions.append(copyButton, rotateButton);
      joinPanel.append(codeLabel, code, actions);
      card.append(joinPanel);
    }
    container.append(card);
  });
}

function renderWorkspacePicker() {
  if (!workspacePickerList) return;
  workspacePickerList.replaceChildren();
  if (workspaceLoadWarning) {
    const warning = document.createElement('p');
    warning.className = 'pack-error';
    warning.setAttribute('role', 'alert');
    warning.textContent = workspaceLoadWarning;
    workspacePickerList.append(warning);
  }
  if (classes.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-note';
    empty.textContent = 'This account has no class workspaces yet. Create your first class to get started.';
    const createButton = document.createElement('button');
    createButton.type = 'button';
    createButton.className = 'button button-primary';
    createButton.dataset.workspaceCreate = 'true';
    createButton.textContent = 'Create a class';
    workspacePickerList.append(empty, createButton);
    return;
  }

  classes.forEach(classItem => {
    const row = document.createElement('article');
    row.className = 'workspace-picker-row';
    const details = document.createElement('div');
    const title = document.createElement('h2');
    title.textContent = classItem.name;
    const description = document.createElement('p');
    const learnerCount = learners.filter(learner => learner.class_id === classItem.id).length;
    const assignmentCount = assignments.filter(assignment => assignment.class_id === classItem.id).length;
    description.textContent = `${classItem.grade_label || 'Class'} · ${learnerCount} learners · ${assignmentCount} assignments`;
    details.append(title, description);
    const openButton = document.createElement('button');
    openButton.type = 'button';
    openButton.className = 'button button-primary';
    openButton.dataset.workspaceOpen = classItem.id;
    openButton.textContent = 'Open workspace';
    row.append(details, openButton);
    workspacePickerList.append(row);
  });
}

function openClientWorkspace(classId) {
  if (!classes.some(item => item.id === classId)) return;
  selectedClassId = classId;
  classSelect.value = classId;
  workspacePicker.hidden = true;
  workspace.hidden = false;
  showPage('overview');
}

function resetClassEditor() {
  editingClassId = null;
  document.getElementById('class-form').reset();
  document.getElementById('class-dialog-title').textContent = 'Create class';
  document.querySelector('#class-form button[type="submit"]').textContent = 'Save class';
}

function openClassEditor(classId) {
  const classItem = classes.find(item => item.id === classId);
  if (!classItem) return;
  const form = document.getElementById('class-form');
  form.reset();
  editingClassId = classItem.id;
  form.elements.name.value = classItem.name || '';
  form.elements.gradeLabel.value = classItem.grade_label || '';
  document.getElementById('class-dialog-title').textContent = 'Edit class details';
  document.querySelector('#class-form button[type="submit"]').textContent = 'Save changes';
  openDialog('class-dialog');
}

function populateClassControls() {
  const selectOptions = classes.map(item => {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = item.grade_label ? `${item.grade_label} · ${item.name}` : item.name;
    return option;
  });

  classSelect.replaceChildren(...selectOptions);
  const assignmentSelect = document.getElementById('assignment-class');
  const learnerSelect = document.getElementById('learner-class');
  assignmentSelect.replaceChildren(...selectOptions.map(option => option.cloneNode(true)));
  learnerSelect.replaceChildren(...selectOptions.map(option => option.cloneNode(true)));

  if (classes.length === 0) {
    classSelect.disabled = true;
    assignmentSelect.disabled = true;
    learnerSelect.disabled = true;
    selectedClassId = null;
    return;
  }

  classSelect.disabled = false;
  assignmentSelect.disabled = false;
  learnerSelect.disabled = false;
  if (!classes.some(item => item.id === selectedClassId)) selectedClassId = classes[0].id;
  classSelect.value = selectedClassId;
  assignmentSelect.value = selectedClassId;
  learnerSelect.value = selectedClassId;
}

function updateInviteLinkAvailability() {
  const classItem = classes.find(item => item.id === inviteClassSelect?.value);
  const canInvite = Boolean(classItem?.join_code);
  if (inviteCopyButton) inviteCopyButton.disabled = !canInvite;
  if (inviteLinkError) {
    inviteLinkError.hidden = canInvite;
    inviteLinkError.textContent = canInvite
      ? ''
      : classes.length
        ? 'This class has no join code yet. Apply the student class-code enrollment migration or create a saved class first.'
        : 'Create a class before sharing a student join link.';
  }
}

function openInviteDialog() {
  const options = classes.map(item => new Option(item.name, item.id));
  inviteClassSelect.replaceChildren(...options);
  if (selectedClassId && classes.some(item => item.id === selectedClassId)) inviteClassSelect.value = selectedClassId;
  else if (classes.length) inviteClassSelect.value = classes[0].id;
  inviteLinkPanel.hidden = true;
  inviteJoinLink.value = '';
  updateInviteLinkAvailability();
  openDialog('invite-dialog');
}

async function submitInvite(event) {
  event.preventDefault();
  const classItem = classes.find(item => item.id === inviteClassSelect.value);
  if (!classItem?.join_code) {
    updateInviteLinkAvailability();
    return;
  }
  const url = new URL(window.location.pathname, window.location.origin);
  url.searchParams.set('join', '1');
  url.hash = `join=${encodeURIComponent(classItem.join_code)}`;
  inviteJoinLink.value = url.toString();
  inviteLinkPanel.hidden = false;
  try {
    await navigator.clipboard.writeText(url.toString());
    inviteLinkStatus.textContent = 'Link copied. Anyone who receives it can join this class; share it privately.';
    showToast('Class join link copied. Share it only with this class.');
  } catch {
    inviteJoinLink.focus();
    inviteJoinLink.select();
    inviteLinkStatus.textContent = 'Automatic copying is unavailable. Copy the selected link and share it only with this class.';
    showToast('Select and copy the class join link.', true);
  }
}

function updateLiveStats() {
  const currentClass = classes.find(item => item.id === selectedClassId);
  const classLearners = currentClass ? learners.filter(item => item.class_id === currentClass.id) : [];
  const classAssignments = currentClass ? assignments.filter(item => item.class_id === currentClass.id) : [];
  updateStat('learners', String(classLearners.length));
  updateStat('active', '—');
  updateStat('activeRate', 'No student sign-ins');
  updateStat('assignments', String(classAssignments.length));
  updateStat('mastery', '—');
  updateWorkspaceStatus();
}

function updateWorkspaceStatus() {
  const currentClass = classes.find(item => item.id === selectedClassId);
  const currentAssignments = currentClass
    ? assignments.filter(item => item.class_id === currentClass.id)
    : [];
  const assignmentIds = new Set(currentAssignments.map(item => item.id));
  const currentSubmissions = assignmentSubmissions.filter(item => assignmentIds.has(item.assignment_id));
  const reviewedCount = currentSubmissions.filter(item => item.reviewed_at || item.coach_feedback?.trim()).length;
  const setText = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  };

  setText('workspace-status-account', guestMode ? 'Guest preview' : currentUser?.email || 'Not signed in');
  setText('workspace-status-access', guestMode
    ? 'Synthetic sample data ? session only'
    : currentUser ? 'Signed in ? private educator workspace' : 'Sign in to load private workspace data');
  setText('workspace-status-classes', String(classes.length));
  setText('workspace-status-learners', String(currentClass ? learners.filter(item => item.class_id === currentClass.id).length : 0));
  setText('workspace-status-class-name', currentClass?.name || 'No class selected');
  setText('workspace-status-assignments', String(currentAssignments.length));
  setText('workspace-status-published', `${currentAssignments.filter(item => item.status === 'published').length} published`);
  setText('workspace-status-attempts', String(currentSubmissions.length));
  setText('workspace-status-reviewed', `${reviewedCount} coach reviewed`);
  setText('workspace-status-scope', guestMode
    ? 'These totals use synthetic demo classes and learner labels. Guest changes are temporary and are not sent to Supabase.'
    : currentUser
      ? `Live data for ${currentClass?.name || 'this account'}. Student attempts are saved only after the learner submits them.`
      : 'Sign in to see private class and practice evidence totals.');
}

async function loadClassroomData(preferredClassId) {
  if (!supabase || !currentUser) return;
  const requestedUserId = currentUser.id;
  const [classResult, assignmentResult, learnerResult, submissionResult, textSubmissionResult] = await Promise.all([
    supabase.from('classes').select('id,name,grade_label,join_code,created_at').order('created_at', { ascending: true }),
    supabase.from('assignments').select('id,class_id,title,description,due_at,status,simulator_challenge_id,competition_pack_review_request_id,competition_pack_snapshot,created_at').order('created_at', { ascending: false }),
    supabase.from('class_members').select('id,class_id,display_name,student_id,created_at').order('created_at', { ascending: true }),
    supabase.from('assignment_submissions').select('id,assignment_id,student_id,simulator_attempt_id,challenge_id,challenge_title,attempt_status,duration_sec,stars,score,competition_pack_score,competition_pack_score_events,robot_inspection,started_at,ended_at,student_note,coach_feedback,reviewed_at,reviewed_by,created_at').order('created_at', { ascending: false }),
    supabase.from('assignment_text_submissions').select('id,assignment_id,student_id,response_text,coach_feedback,reviewed_at,reviewed_by,created_at').order('created_at', { ascending: false })
  ]);
  if (currentUser?.id !== requestedUserId) return;
  if (classResult.error) throw classResult.error;

  const relatedErrors = [
    assignmentResult.error && 'assignments',
    learnerResult.error && 'learner labels',
    submissionResult.error && 'simulator submissions',
    textSubmissionResult.error && 'written submissions'
  ].filter(Boolean);
  workspaceLoadWarning = relatedErrors.length
    ? `Your class list loaded, but ${relatedErrors.join(', ')} could not be loaded from Supabase. You can still open your class; some counts or details may be missing.`
    : '';
  classes = classResult.data || [];
  assignments = assignmentResult.error ? [] : assignmentResult.data || [];
  learners = learnerResult.error ? [] : learnerResult.data || [];
  assignmentSubmissions = submissionResult.error ? [] : submissionResult.data || [];
  assignmentTextSubmissions = textSubmissionResult.error ? [] : textSubmissionResult.data || [];
  if (preferredClassId) selectedClassId = preferredClassId;
  populateClassControls();
  updateLiveStats();
  renderClassCards();
  renderAssignments();
  renderLearners();
  renderPracticeReport();
  await loadSharedCompetitionPackDrafts();
  renderWorkspacePicker();
}

async function loadSharedCompetitionPackDrafts() {
  if (!supabase || !currentUser) {
    sharedCompetitionPackDrafts = null;
    competitionPackReviewStorageAvailable = false;
    competitionPackReviewerAccessAvailable = false;
    isCompetitionPackReviewer = false;
    updateCompetitionPackStorageNote();
    populateCompetitionPackAssignmentOptions();
    renderCompetitionPackDrafts();
    renderCompetitionPackReviewQueue();
    return;
  }
  const requestedUserId = currentUser.id;
  const { data, error } = await supabase
    .from('competition_packs')
    .select('id,name,season,region,status,schema_version,revision,pack_data,created_at,updated_at')
    .order('updated_at', { ascending: false });
  if (currentUser?.id !== requestedUserId) return;
  if (error) {
    sharedCompetitionPackDrafts = null;
    competitionPackReviewStorageAvailable = false;
    competitionPackReviewerAccessAvailable = false;
    isCompetitionPackReviewer = false;
    updateCompetitionPackStorageNote('Supabase draft storage is unavailable. Check the competition-pack migration and connection; local drafts are not used in a signed-in workspace.');
    populateCompetitionPackAssignmentOptions();
    renderCompetitionPackDrafts();
    return;
  }
  sharedCompetitionPackDrafts = data.map(row => ({
    ...row.pack_data,
    storedSnapshot: row.pack_data,
    id: row.id,
    name: row.name,
    season: row.season,
    region: row.region,
    status: row.status,
    schemaVersion: row.schema_version,
    revision: row.revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }));
  const [reviewResult, reviewerResult] = await Promise.all([
    supabase.from('competition_pack_review_requests')
      .select('id,competition_pack_id,teacher_id,pack_revision,pack_snapshot,status,reviewer_notes,created_at,reviewed_at,reviewed_by')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase.from('competition_pack_reviewers')
      .select('user_id')
      .eq('user_id', currentUser.id)
      .maybeSingle()
  ]);
  if (currentUser?.id !== requestedUserId) return;
  if (reviewResult.error) {
    competitionPackReviewRequests = [];
    competitionPackReviewStorageAvailable = false;
    competitionPackReviewerAccessAvailable = false;
    isCompetitionPackReviewer = false;
    updateCompetitionPackStorageNote('Shared drafts are available, but review status is not. Check the competition-pack review migration.');
  } else {
    competitionPackReviewRequests = reviewResult.data;
    competitionPackReviewStorageAvailable = true;
    competitionPackReviewerAccessAvailable = !reviewerResult.error;
    isCompetitionPackReviewer = competitionPackReviewerAccessAvailable && Boolean(reviewerResult.data);
    updateCompetitionPackStorageNote(reviewerResult.error
      ? 'Shared drafts are available; reviewer access setup is unavailable.'
      : '');
  }
  populateCompetitionPackAssignmentOptions();
  renderAssignments();
  renderCompetitionPackDrafts();
  renderCompetitionPackReviewQueue();
}

async function setAuthenticatedView(user) {
  const requestId = ++authViewRequest;
  if (guestMode) return;
  currentUser = user;

  let profileDisplayName = '';
  if (user) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('display_name')
        .eq('id', user.id)
        .maybeSingle();
      if (!error) profileDisplayName = data?.display_name?.trim() || '';
    } catch {
      // Auth metadata and email remain available if the optional profile row is missing.
    }
    if (requestId !== authViewRequest || guestMode || currentUser?.id !== user.id) return;
  }

  assignmentSubmitButton.textContent = user ? 'Save assignment draft' : 'Add to demo view';
  competitionPackReviewRequests = [];
  populateCompetitionPackAssignmentOptions();
  guestDemoButton.hidden = isConfigured || Boolean(user);
  guestDemoNote.hidden = isConfigured || Boolean(user);
  competitionReviewPanel.hidden = true;
  sharedCompetitionPackDrafts = null;
  competitionPackReviewStorageAvailable = false;
  competitionPackReviewerAccessAvailable = false;
  isCompetitionPackReviewer = false;
  competitionPackReviewRequests = [];
  renderCompetitionPackDrafts();
  document.body.classList.toggle('auth-locked', !user);
  authGate.hidden = Boolean(user);
  workspace.hidden = true;
  workspacePicker.hidden = !user;

  if (!user) {
    classes = [];
    assignments = [];
    learners = [];
    selectedClassId = null;
    assignmentSubmissions = [];
    assignmentTextSubmissions = [];
    studentClassId = null;
    publishedStudentAssignments = [];
    studentSubmissions = [];
    studentTextSubmissions = [];
    populateClassControls();
    updateLiveStats();
    renderClassCards();
    renderAssignments();
    renderLearners();
    renderPracticeReport();
    renderCompetitionPackReviewQueue();
    workspacePickerList.replaceChildren();
    workspaceLoadWarning = '';
    accountAction.textContent = '＋ Invite learners';
    accountAction.dataset.action = 'sign-in';
    accountAction.textContent = 'Sign in';
    accountAction.title = 'Sign in to your educator account';
    accountAction.setAttribute('aria-label', 'Sign in to your educator account');
    document.querySelector('.profile-name').textContent = 'Educator account';
    document.querySelector('.profile-role').textContent = 'Sign in to load your workspace';
    return;
  }

  document.body.dataset.mode = 'live';
  document.getElementById('sample-report-checkins').hidden = true;
  const registeredNames = [
    profileDisplayName,
    user.user_metadata?.display_name,
    user.user_metadata?.full_name,
    user.user_metadata?.name
  ].map(value => typeof value === 'string' ? value.trim() : '')
    .filter(value => value && value.toLowerCase() !== 'teacher');
  const displayName = registeredNames[0] || user.email?.split('@')[0] || 'Educator';
  const accountRole = user.user_metadata?.account_role === 'coach' ? 'Coach'
    : user.user_metadata?.account_role === 'teacher' ? 'Teacher' : 'Educator';
  const practiceSetting = ({ school: 'School setting', club: 'Robotics club', independent: 'Independent practice' })[user.user_metadata?.practice_setting] || 'Personal workspace';
  document.querySelector('#overview-title').textContent = `Welcome, ${displayName}`;
  document.querySelector('#overview-title').setAttribute('aria-label', `Overview for ${displayName}`);
  document.querySelector('#overview-title').nextElementSibling.textContent = user.email
    ? `Signed in as ${user.email} · ${practiceSetting}. Your classes and learning data are loaded from your private Supabase account.`
    : `Signed in to your private Supabase account · ${practiceSetting}.`;
  document.querySelector('.avatar').textContent = displayName.slice(0, 1).toUpperCase();
  document.querySelector('.profile-name').textContent = displayName;
  document.querySelector('.profile-role').textContent = `${accountRole} · ${practiceSetting}`;
  accountAction.textContent = 'Sign out';
  accountAction.dataset.action = 'signout';
  accountAction.title = user.email ? `Signed in as ${user.email}. Sign out` : 'Sign out of your educator account';
  accountAction.setAttribute('aria-label', user.email ? `Sign out ${displayName} (${user.email})` : 'Sign out');
  document.getElementById('mode-notice').textContent =
    'Connected to your private Supabase workspace. Students can submit written work or simulator practice for published assignments and receive coach feedback.';

  workspacePickerList.replaceChildren(Object.assign(document.createElement('p'), {
    className: 'empty-note',
    textContent: 'Loading your private class workspaces from Supabase…'
  }));
  try {
    await loadClassroomData();
    if (requestId === authViewRequest && currentUser?.id === user.id) {
      if (classes.length === 1) openClientWorkspace(classes[0].id);
      else renderWorkspacePicker();
    }
  } catch (error) {
    if (requestId === authViewRequest && currentUser?.id === user.id) {
      workspaceLoadWarning = '';
      workspacePickerList.replaceChildren();
      const warning = document.createElement('p');
      warning.className = 'pack-error';
      warning.setAttribute('role', 'alert');
      warning.textContent = `Could not load your class list from Supabase: ${error.message}`;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'button button-primary';
      retry.dataset.workspaceRetry = 'true';
      retry.textContent = 'Try again';
      workspacePickerList.append(warning, retry);
    }
  }
}

function setAuthMode(mode) {
  authMode = mode;
  const isSignUp = mode === 'sign-up';
  document.getElementById('auth-title').textContent = isSignUp ? 'Create an educator account' : 'Sign in to mBot2 Studio';
  document.getElementById('auth-description').textContent = isSignUp
    ? 'Choose whether you teach or coach and your usual setting. These choices label your account; shared school workspaces need a separate setup.'
    : 'Sign in with the educator account that owns your classroom. New accounts start with an empty workspace; students join with a class code.';
  document.getElementById('auth-submit').textContent = isSignUp ? 'Create account' : 'Sign in';
  document.getElementById('auth-name-field').hidden = !isSignUp;
  document.getElementById('auth-name').required = isSignUp;
  document.getElementById('auth-account-context').hidden = !isSignUp;
  document.getElementById('auth-account-role').required = isSignUp;
  document.getElementById('auth-practice-setting').required = isSignUp;
  document.getElementById('auth-password').autocomplete = isSignUp ? 'new-password' : 'current-password';
  authModeToggle.textContent = isSignUp ? 'Already have an account? Sign in' : 'New educator or coach? Create an account';
  authError.textContent = '';
}

function enterGuestDemo() {
  if (isConfigured) {
    authError.textContent = 'Guest preview is disabled. Sign in with your educator account.';
    return;
  }
  guestMode = true;
  currentUser = null;
  setGuestIdentity();
  assignmentSubmissions = [];
  assignmentTextSubmissions = [];
  studentClassId = null;
  publishedStudentAssignments = [];
  studentSubmissions = [];
  studentTextSubmissions = [];
  guestCompetitionPackDrafts = [];
  sharedCompetitionPackDrafts = null;
  competitionPackReviewRequests = [];
  populateCompetitionPackAssignmentOptions();
  competitionPackReviewStorageAvailable = false;
  competitionPackReviewerAccessAvailable = false;
  isCompetitionPackReviewer = false;
  classes = demoClasses.map(item => ({ ...item }));
  assignments = guestDemoAssignments.map(item => ({ ...item }));
  learners = guestDemoLearners.map(item => ({ ...item }));
  selectedClassId = classes[0].id;
  authGate.hidden = true;
  workspace.hidden = false;
  studentJoin.hidden = true;
  guestDemoButton.hidden = true;
  guestDemoNote.hidden = true;
  document.body.classList.remove('auth-locked');
  document.body.dataset.mode = 'guest';
  document.getElementById('mode-notice').textContent =
    'Guest preview: this workspace uses synthetic sample data. Your changes stay in memory for this session; nothing is sent to Supabase or saved in this browser.';
  document.getElementById('sample-analytics').hidden = false;
  document.getElementById('live-analytics').hidden = true;
  document.getElementById('sample-reports').hidden = false;
  document.getElementById('live-reports').hidden = true;
  document.getElementById('sample-report-checkins').hidden = false;
  document.getElementById('roster-description').textContent =
    'Synthetic sample labels only. No real student records or progress are available in guest mode.';
  assignmentSubmitButton.textContent = 'Add temporary assignment';
  accountAction.textContent = 'Sign in';
  accountAction.dataset.action = 'sign-in';
  accountAction.title = 'Sign in to your educator account';
  accountAction.setAttribute('aria-label', 'Sign in to your educator account');
  populateClassControls();
  updateDemoClass();
  renderClassCards();
  renderAssignments();
  renderLearners();
  resetCompetitionPackForm();
  renderCompetitionPackDrafts();
  renderCompetitionPackReviewQueue();
  showPage('overview');
  showToast('You are exploring with sample data as a guest.');
}

function exitGuestDemo() {
  guestMode = false;
  currentUser = null;
  assignmentSubmissions = [];
  assignmentTextSubmissions = [];
  studentClassId = null;
  publishedStudentAssignments = [];
  studentSubmissions = [];
  studentTextSubmissions = [];
  guestCompetitionPackDrafts = [];
  assignmentSubmitButton.textContent = 'Save assignment draft';
  classes = [];
  assignments = [];
  learners = [];
  selectedClassId = null;
  sharedCompetitionPackDrafts = null;
  competitionPackReviewRequests = [];
  populateCompetitionPackAssignmentOptions();
  authGate.hidden = false;
  workspace.hidden = true;
  document.body.classList.add('auth-locked');
  document.body.dataset.mode = isConfigured ? 'live' : 'configuration-error';
  authForm.hidden = !isConfigured;
  authModeToggle.hidden = !isConfigured;
  guestDemoButton.hidden = isConfigured;
  guestDemoNote.hidden = isConfigured;
  accountAction.textContent = '＋ Invite learners';
  accountAction.dataset.action = 'sign-in';
  accountAction.textContent = 'Sign in';
  accountAction.title = 'Sign in to your educator account';
  accountAction.setAttribute('aria-label', 'Sign in to your educator account');
  accountAction.textContent = isConfigured ? 'Sign in' : 'Account setup';
  accountAction.dataset.action = isConfigured ? 'sign-in' : 'setup-required';
  accountAction.title = isConfigured ? 'Sign in to your educator account' : 'Connect Supabase to use a real educator account';
  accountAction.setAttribute('aria-label', accountAction.title);
  document.getElementById('sample-analytics').hidden = true;
  document.getElementById('live-analytics').hidden = false;
  document.getElementById('sample-reports').hidden = true;
  document.getElementById('live-reports').hidden = false;
  document.getElementById('sample-report-checkins').hidden = true;
  document.getElementById('roster-description').textContent =
    'Guest demo uses synthetic labels only. Real student attempts are not available in this sample workspace.';
  populateClassControls();
  renderClassCards();
  renderAssignments();
  renderLearners();
  if (isConfigured) setAuthMode('sign-in');
  else {
    document.getElementById('auth-title').textContent = 'Supabase setup is incomplete';
    document.getElementById('auth-description').textContent =
      clientConfigError || 'Set both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local, then restart the classroom dev server.';
    authError.textContent = '';
  }
  competitionReviewPanel.hidden = true;
  showToast('Guest preview ended. Sign in to save your own educator workspace.');
}

async function submitAuth(event) {
  event.preventDefault();
  const submitButton = document.getElementById('auth-submit');
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  authError.textContent = '';
  submitButton.disabled = true;
  submitButton.textContent = authMode === 'sign-up' ? 'Creating account…' : 'Signing in…';

  try {
    if (authMode === 'sign-up') {
      const displayName = document.getElementById('auth-name').value.trim();
      const accountRole = document.getElementById('auth-account-role').value;
      const practiceSetting = document.getElementById('auth-practice-setting').value;
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName, account_role: accountRole, practice_setting: practiceSetting },
          emailRedirectTo: window.location.origin + window.location.pathname
        }
      });
      if (error) throw error;
      if (!data.session) {
        setAuthMode('sign-in');
        authError.textContent = 'Account created. Check your email to confirm the address, then sign in.';
      } else {
        showToast(accountRole === 'coach' ? 'Coach account created.' : 'Teacher account created.');
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (error) {
    authError.textContent = error.message || 'Sign-in failed. Check your connection and account details.';
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = authMode === 'sign-up' ? 'Create account' : 'Sign in';
  }
}

async function submitAssignment(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const title = document.getElementById('assignment-name').value.trim();
  const description = form.elements.description.value.trim().slice(0, 2000);
  const dueDate = form.elements.due.value || null;
  const classId = form.elements.class.value;
  const activityId = form.elements.simulatorChallengeId.value;
  const reviewRequestId = form.elements.competitionPackReviewRequestId.value || null;
  const approvedPack = reviewRequestId
    ? competitionPackReviewRequests.find(request => request.id === reviewRequestId && request.status === 'approved' && request.teacher_id === currentUser?.id)
    : null;
  if (reviewRequestId && !approvedPack) {
    showError('Choose an approved competition pack from your educator account, or leave that field empty.');
    return;
  }
  if (approvedPack) {
    const compatibilityError = getCompetitionPackPracticeError(activityId, approvedPack.pack_snapshot);
    if (compatibilityError) {
      showError(compatibilityError);
      return;
    }
  }

  if (editingAssignmentId) {
    const assignment = assignments.find(item => item.id === editingAssignmentId);
    if (!assignment) {
      showError('This assignment is no longer available. Refresh the class and try again.');
      return;
    }
    const hasSubmissions = assignmentSubmissions.some(item => item.assignment_id === assignment.id);
    const lockMission = assignment.status === 'published' || hasSubmissions;
    if (supabase && currentUser) {
      try {
        const updates = { title, description, due_at: dueDate };
        if (!lockMission) {
          updates.simulator_challenge_id = activityId ? Number(activityId) : null;
          updates.competition_pack_review_request_id = approvedPack?.id || null;
          updates.competition_pack_snapshot = approvedPack?.pack_snapshot || null;
        }
        const { error } = await supabase.from('assignments').update(updates).eq('id', assignment.id);
        if (error) throw error;
        document.getElementById('assignment-dialog').close();
        resetAssignmentEditor();
        await loadClassroomData(assignment.class_id);
        showToast('Assignment changes saved.');
      } catch (error) {
        showError(`Could not update assignment: ${error.message}`);
      }
      return;
    }
    Object.assign(assignment, {
      title,
      description,
      due_at: dueDate
    });
    if (!lockMission) assignment.simulator_challenge_id = activityId ? Number(activityId) : null;
    document.getElementById('assignment-dialog').close();
    resetAssignmentEditor();
    renderAssignments();
    renderClassCards();
    updateDemoClass();
    showToast('Assignment changes updated in this temporary workspace.');
    return;
  }

  if (supabase && currentUser) {
    try {
      const { error } = await supabase.from('assignments').insert({
        class_id: classId,
        title,
        description,
        due_at: dueDate,
        status: 'draft',
        simulator_challenge_id: activityId ? Number(activityId) : null,
        competition_pack_review_request_id: approvedPack?.id || null,
        competition_pack_snapshot: approvedPack?.pack_snapshot || null
      });
      if (error) throw error;
      form.reset();
      document.getElementById('assignment-dialog').close();
      await loadClassroomData(classId);
      showToast('Assignment saved to this teacher-owned class.');
    } catch (error) {
      showError(`Could not save assignment: ${error.message}`);
    }
    return;
  }

  assignments.unshift({
    id: guestMode ? crypto.randomUUID() : `demo-${Date.now()}`,
    class_id: classId,
    title,
    description: description || (guestMode ? 'Temporary guest assignment' : 'New demo assignment'),
    due_at: dueDate,
    status: 'draft',
    simulator_challenge_id: activityId ? Number(activityId) : null,
    competition_pack_review_request_id: null,
    competition_pack_snapshot: null
  });
  form.reset();
  if (selectedClassId) document.getElementById('assignment-class').value = selectedClassId;
  document.getElementById('assignment-dialog').close();
  renderAssignments();
  renderClassCards();
  updateDemoClass();
  showToast(guestMode ? 'Assignment added to this guest session only.' : 'Added to this temporary demo view only; nothing was saved.');
}

async function submitClass(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const name = form.elements.name.value.trim();
  const gradeLabel = form.elements.gradeLabel.value.trim();
  if (editingClassId) {
    const classItem = classes.find(item => item.id === editingClassId);
    if (!classItem) {
      showError('This class is no longer available. Refresh your workspace and try again.');
      return;
    }
    if (supabase && currentUser) {
      try {
        const { error } = await supabase.from('classes').update({ name, grade_label: gradeLabel }).eq('id', classItem.id);
        if (error) throw error;
        const classId = classItem.id;
        document.getElementById('class-dialog').close();
        resetClassEditor();
        await loadClassroomData(classId);
        showToast('Class details updated.');
      } catch (error) {
        showError(`Could not update class: ${error.message}`);
      }
      return;
    }
    classItem.name = name;
    classItem.grade_label = gradeLabel;
    document.getElementById('class-dialog').close();
    resetClassEditor();
    populateClassControls();
    renderClassCards();
    renderAssignments();
    renderLearners();
    updateDemoClass();
    showToast('Class details updated in this temporary workspace.');
    return;
  }
  if (!supabase || !currentUser) {
    showToast(guestMode ? 'Guest demo classes are sample-only. Sign in to create your own class.' : 'Connect Supabase and sign in to save a real class.');
    document.getElementById('class-dialog').close();
    return;
  }

  try {
    const { data, error } = await supabase.from('classes').insert({
      teacher_id: currentUser.id,
      name,
      grade_label: gradeLabel
    }).select('id').single();
    if (error) throw error;
    form.reset();
    document.getElementById('class-dialog').close();
    await loadClassroomData(data.id);
    showToast('Class saved to your private workspace.');
  } catch (error) {
    showError(`Could not save class: ${error.message}`);
  }
}

async function submitLearner(event) {
  event.preventDefault();
  if (!supabase || !currentUser) {
    showToast(guestMode ? 'Guest demo learners are sample-only. Sign in to add a class roster.' : 'Connect Supabase and sign in to save a learner label.');
    document.getElementById('learner-dialog').close();
    return;
  }

  const form = event.currentTarget;
  try {
    const { error } = await supabase.from('class_members').insert({
      class_id: form.elements.class.value,
      display_name: form.elements.displayName.value.trim()
    });
    if (error) throw error;
    const classId = form.elements.class.value;
    form.reset();
    document.getElementById('learner-dialog').close();
    await loadClassroomData(classId);
    showToast('Pseudonymous learner label saved.');
  } catch (error) {
    showError(`Could not save learner label: ${error.message}`);
  }
}

function readStudentClassContext() {
  try {
    const saved = JSON.parse(localStorage.getItem(STUDENT_CLASS_CONTEXT_KEY) || 'null');
    if (!saved || typeof saved.classId !== 'string' || typeof saved.className !== 'string') return null;
    return saved;
  } catch {
    return null;
  }
}

function saveStudentClassContext(classId, className, learnerLabel) {
  try {
    localStorage.setItem(STUDENT_CLASS_CONTEXT_KEY, JSON.stringify({
      classId,
      className,
      learnerLabel: String(learnerLabel || '').slice(0, 40)
    }));
  } catch {
    // The student can still use the open page if browser storage is unavailable.
  }
}

async function restoreStudentWorkspace() {
  if (!supabase) return;
  if (joinLinkParams.has('join')) return;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const student = data.session?.user;
  if (!student) return;
  if (!student.is_anonymous) {
    studentJoinError.textContent = 'This browser is signed in to an educator account. Open the student workspace in a separate browser profile or on the student’s device.';
    return;
  }

  const saved = readStudentClassContext();
  if (!saved) return;
  try {
    await loadPublishedAssignments(saved.classId, saved.className);
    studentJoinForm.hidden = true;
    studentJoinSuccess.textContent = `Welcome back${saved.learnerLabel ? `, ${saved.learnerLabel}` : ''}. Your class and coach feedback are up to date.`;
    studentJoinSuccess.hidden = false;
  } catch (restoreError) {
    try { localStorage.removeItem(STUDENT_CLASS_CONTEXT_KEY); } catch { /* Storage may be unavailable. */ }
    studentJoinError.textContent = `Your saved class could not be reopened: ${restoreError.message}. Join again with your class link or code.`;
  }
}

async function submitStudentJoin(event) {
  event.preventDefault();
  studentJoinError.textContent = '';
  studentJoinSuccess.hidden = true;
  const submitButton = document.getElementById('student-join-submit');
  submitButton.disabled = true;
  submitButton.textContent = 'Joining…';

  try {
    if (!supabase) throw new Error('Student access is not configured. Ask your teacher to check the classroom setup.');
    const joinCode = studentJoinCode.value.trim().toUpperCase();
    const displayName = studentJoinName.value.trim();
    if (!joinCode || !displayName) {
      throw new Error('Enter both your class code and a classroom pseudonym.');
    }

    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    let user = sessionData.session?.user;
    if (user && !user.is_anonymous) {
      throw new Error('This browser is signed in to a teacher account. Open the student link in a separate browser profile.');
    }
    if (!user) {
      const { data, error } = await supabase.auth.signInAnonymously();
      if (error) {
        if (error.message.toLowerCase().includes('anonymous')) {
          throw new Error('Anonymous student access is not enabled yet. Ask your teacher to enable it in Supabase Authentication settings.');
        }
        throw error;
      }
      user = data.user;
    }

    const { data, error } = await supabase.rpc('join_class_with_code', {
      p_join_code: joinCode,
      p_display_name: displayName
    });
    if (error) throw error;
    const result = Array.isArray(data) ? data[0] : data;
    if (!result?.success) throw new Error(result?.message || 'Could not join this class. Check the code with your teacher.');

    // Load published assignments for this student's class
    await loadPublishedAssignments(result.joined_class_id, result.joined_class_name);
    saveStudentClassContext(result.joined_class_id, result.joined_class_name, result.learner_label);
    studentJoinForm.hidden = true;
    studentJoinSuccess.textContent = result.already_joined
      ? `You’re already joined to ${result.joined_class_name} as ${result.learner_label}. You’re on the teacher roster.`
      : `You joined ${result.joined_class_name} as ${result.learner_label}. You’re on the teacher roster.`;
    studentJoinSuccess.hidden = false;
  } catch (error) {
    studentJoinError.textContent = error.message || 'Could not join this class. Check the code with your teacher.';
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Join class';
  }
}

function appendStudentCompetitionPack(item, pack) {
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = `Competition practice: ${pack.name || 'Reviewed pack'} · Revision ${pack.revision || '—'}`;
  details.append(summary);
  const field = pack.field || {};
  const fieldSummary = document.createElement('p');
  fieldSummary.textContent = `${pack.region || 'Region not specified'} · ${pack.season || 'Season not specified'} · Field ${field.widthMm || '—'} × ${field.depthMm || '—'} mm · ${pack.matchDurationSec || '—'} seconds`;
  details.append(fieldSummary);
  appendReviewList(details, 'Field layout objects', field.elements, object => `${object.kind || 'reference'} · ${object.name || 'Object'} · x ${object.x} mm, y ${object.y} mm · ${object.width} × ${object.depth} mm`);
  appendReviewList(details, 'Rules', pack.rules);
  appendReviewList(details, 'Scoring', pack.scoring, entry => `${entry.action}: ${entry.points} points · ${entry.trigger}`);
  const robot = pack.robotConstraints || {};
  appendReviewList(details, 'Robot constraints', [
    robot.maxWidthMm && `Maximum width: ${robot.maxWidthMm} mm`,
    robot.maxLengthMm && `Maximum length: ${robot.maxLengthMm} mm`,
    robot.maxHeightMm && `Maximum height: ${robot.maxHeightMm} mm`,
    robot.maxWheelDiameterMm && `Maximum wheel diameter: ${robot.maxWheelDiameterMm} mm`,
    robot.maxWeightG && `Maximum weight: ${robot.maxWeightG} g`,
    robot.notes && `Notes: ${robot.notes}`
  ].filter(Boolean));
  const note = document.createElement('p');
  note.className = 'field-hint';
  note.textContent = 'This is the reviewed revision attached by your teacher. Confirm physical setup and official event instructions before competing.';
  details.append(note);
  item.append(details);
}

function readLocalPracticeAttempts() {
  try {
    const saved = JSON.parse(localStorage.getItem(PRACTICE_ATTEMPTS_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter(attempt => attempt && typeof attempt.id === 'string') : [];
  } catch {
    return [];
  }
}

function cacheStudentCompetitionPacks(assignmentsForClass) {
  try {
    const snapshots = {};
    assignmentsForClass.forEach(assignment => {
      const snapshot = assignment.competition_pack_snapshot;
      if (snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot)) {
        if (!getCompetitionPackPracticeError(assignment.simulator_challenge_id, snapshot)) {
          snapshots[assignment.id] = snapshot;
        }
      }
    });
    localStorage.setItem(ASSIGNED_PACK_CACHE_KEY, JSON.stringify(snapshots));
  } catch {
    // The student can still read the pack on this page if local storage is unavailable.
  }
}

const robotInspectionStatusLabels = {
  within_defined_limits: 'Within configured limits',
  over_pack_limit: 'Over one or more pack limits',
  partial_check: 'Partial check',
  no_limits: 'No size limits configured',
  not_checked: 'Robot STL not checked'
};

function sanitizeRobotInspectionSnapshot(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.source !== 'assigned_pack') return null;
  const safeNumber = (number, maximum) => Number.isFinite(number) && number > 0 && number <= maximum
    ? Math.round(number * 10) / 10 : null;
  const measured = value.measuredMm && typeof value.measuredMm === 'object' ? value.measuredMm : {};
  const limits = value.limitsMm && typeof value.limitsMm === 'object' ? value.limitsMm : {};
  const allowedStatuses = new Set(Object.keys(robotInspectionStatusLabels));
  const recordedAtMs = Date.parse(value.recordedAt);
  return {
    schemaVersion: 1,
    source: 'assigned_pack',
    packId: typeof value.packId === 'string' ? value.packId.slice(0, 80) : '',
    packName: typeof value.packName === 'string' ? value.packName.slice(0, 120) : 'Competition pack',
    packRevision: Number.isInteger(value.packRevision) && value.packRevision > 0 ? value.packRevision : null,
    recordedAt: Number.isFinite(recordedAtMs) ? new Date(recordedAtMs).toISOString() : null,
    status: allowedStatuses.has(value.status) ? value.status : 'not_checked',
    measuredMm: {
      length: safeNumber(measured.length, 20000),
      width: safeNumber(measured.width, 20000),
      height: safeNumber(measured.height, 20000),
      wheelDiameter: safeNumber(measured.wheelDiameter, 1000)
    },
    limitsMm: {
      length: safeNumber(limits.length, 20000),
      width: safeNumber(limits.width, 20000),
      height: safeNumber(limits.height, 20000),
      wheelDiameter: safeNumber(limits.wheelDiameter, 1000)
    },
    maxWeightG: safeNumber(value.maxWeightG, 1000000),
    measuredWeightG: safeNumber(value.measuredWeightG, 500000),
    completeBuildConfirmed: value.completeBuildConfirmed === true,
    uncheckedDimensions: Array.isArray(value.uncheckedDimensions)
      ? [...new Set(value.uncheckedDimensions.filter(name => ['length', 'width', 'height'].includes(name)))].slice(0, 3)
      : [],
    missingWheelCheck: Boolean(value.missingWheelCheck),
    missingWeightCheck: Boolean(value.missingWeightCheck)
  };
}

function renderRobotInspectionSummary(value) {
  const inspection = sanitizeRobotInspectionSnapshot(value);
  if (!inspection) return null;
  const summary = document.createElement('section');
  summary.className = 'field-hint submission-robot-inspection';
  const heading = document.createElement('strong');
  heading.textContent = 'Robot envelope check';
  const pack = document.createElement('p');
  pack.textContent = `${inspection.packName}${inspection.packRevision ? ` · Revision ${inspection.packRevision}` : ''} · Student-recorded check`;
  const result = document.createElement('p');
  result.textContent = `Result: ${robotInspectionStatusLabels[inspection.status]}`;
  const formatMm = value => value === null ? 'not recorded' : `${value} mm`;
  const measured = document.createElement('p');
  measured.textContent = `Measured body L × W × H: ${formatMm(inspection.measuredMm.length)} × ${formatMm(inspection.measuredMm.width)} × ${formatMm(inspection.measuredMm.height)}`;
  const limits = document.createElement('p');
  limits.textContent = `Pack limits L × W × H: ${formatMm(inspection.limitsMm.length)} × ${formatMm(inspection.limitsMm.width)} × ${formatMm(inspection.limitsMm.height)}`;
  const wheel = document.createElement('p');
  wheel.textContent = `Wheel diameter: ${formatMm(inspection.measuredMm.wheelDiameter)} · pack maximum: ${formatMm(inspection.limitsMm.wheelDiameter)}`;
  summary.append(heading, pack, result, measured, limits, wheel);
  if (inspection.uncheckedDimensions.length || inspection.missingWheelCheck || inspection.missingWeightCheck || !inspection.completeBuildConfirmed) {
    const incomplete = document.createElement('p');
    const missing = inspection.uncheckedDimensions.length
      ? `No limit was configured for ${inspection.uncheckedDimensions.join(', ')}.` : '';
    incomplete.textContent = [
      missing,
      inspection.missingWheelCheck ? 'Wheel diameter was not entered.' : '',
      inspection.missingWeightCheck ? 'Complete robot weight was not entered.' : '',
      !inspection.completeBuildConfirmed ? 'Complete physical build was not confirmed.' : ''
    ].filter(Boolean).join(' ');
    summary.append(incomplete);
  }
  if (inspection.maxWeightG !== null || inspection.measuredWeightG !== null) {
    const weight = document.createElement('p');
    weight.textContent = `Complete robot weight: ${inspection.measuredWeightG === null ? 'not recorded' : `${inspection.measuredWeightG} g`} · pack maximum: ${inspection.maxWeightG === null ? 'not specified' : `${inspection.maxWeightG} g`}`;
    summary.append(weight);
  }
  const physicalCheck = document.createElement('p');
  physicalCheck.textContent = `Complete physical build check: ${inspection.completeBuildConfirmed ? 'confirmed by student' : 'not confirmed'}`;
  summary.append(physicalCheck);
  const note = document.createElement('p');
  note.textContent = 'Robot weight and complete-build confirmation are student-reported. Verify the assembled robot physically before treating it as competition-compliant.';
  summary.append(note);
  return summary;
}

function formatPracticeAttempt(attempt) {
  const status = attempt.attempt_status || attempt.status || 'unknown';
  const duration = Number.isInteger(attempt.duration_sec)
    ? attempt.duration_sec
    : Number.isInteger(attempt.durationSec) ? attempt.durationSec : null;
  const stars = Number.isInteger(attempt.stars) ? attempt.stars : 0;
  const parts = [status, duration === null ? '' : `${duration} sec`, `${stars} stars`].filter(Boolean);
  if (Number.isInteger(attempt.score)) parts.push(`simulator score ${attempt.score}`);
  const packScore = Number.isInteger(attempt.competition_pack_score)
    ? attempt.competition_pack_score
    : attempt.competitionPackScore;
  if (Number.isInteger(packScore)) parts.push(`assigned-pack zone practice ${packScore} pts`);
  const inspection = sanitizeRobotInspectionSnapshot(attempt.robot_inspection || attempt.robotInspection);
  if (inspection) parts.push(`robot check: ${robotInspectionStatusLabels[inspection.status]}`);
  return parts.join(' · ');
}

function renderPracticeReport() {
  const rows = document.getElementById('practice-report-rows');
  if (!rows) return;
  rows.replaceChildren();

  const currentClass = classes.find(item => item.id === selectedClassId);
  const classAssignments = currentClass ? assignments.filter(item => item.class_id === currentClass.id) : [];
  const assignmentById = new Map(classAssignments.map(item => [item.id, item]));
  const submissions = assignmentSubmissions
    .filter(item => assignmentById.has(item.assignment_id))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const learnerIds = new Set(submissions.map(item => item.student_id));
  const reviewedCount = submissions.filter(item => item.reviewed_at).length;

  document.getElementById('report-attempt-count').textContent = String(submissions.length);
  document.getElementById('report-learner-count').textContent = String(learnerIds.size);
  document.getElementById('report-reviewed-count').textContent = `${reviewedCount} / ${submissions.length}`;
  document.getElementById('report-assignment-count').textContent = `${new Set(submissions.map(item => item.assignment_id)).size} / ${classAssignments.length}`;
  document.getElementById('practice-report-caption').textContent = currentClass
    ? `${currentClass.name} · ${submissions.length} submitted attempt${submissions.length === 1 ? '' : 's'}`
    : 'Select a class to review submitted practice evidence.';
  document.getElementById('practice-report-empty').hidden = submissions.length > 0;
  document.getElementById('practice-report-export').disabled = submissions.length === 0;
  document.getElementById('practice-report-export').textContent = '↓ Export class evidence CSV';

  submissions.forEach(submission => {
    const row = document.createElement('tr');
    const learner = learners.find(item => item.student_id === submission.student_id);
    const assignment = assignmentById.get(submission.assignment_id);
    const inspection = sanitizeRobotInspectionSnapshot(submission.robot_inspection);
    const result = [
      `${Number.isInteger(submission.stars) ? submission.stars : 0} stars`,
      Number.isInteger(submission.score) ? `simulator ${submission.score}` : '',
      Number.isInteger(submission.competition_pack_score) ? `zones ${submission.competition_pack_score} pts` : '',
      inspection ? `robot check: ${robotInspectionStatusLabels[inspection.status]}` : ''
    ].filter(Boolean).join(' · ');
    const submittedDate = new Date(submission.created_at);
    const submitted = Number.isNaN(submittedDate.valueOf()) ? 'Date unavailable' : submittedDate.toLocaleString();
    [
      learner?.display_name || 'Student label unavailable',
      `${assignment?.title || 'Assignment'} · ${submission.challenge_title}`,
      `${submission.attempt_status} · ${Number.isInteger(submission.duration_sec) ? `${submission.duration_sec} sec` : 'duration not recorded'}`,
      result,
      submission.reviewed_at ? 'Reviewed' : 'Awaiting review',
      submitted
    ].forEach(value => appendTextCell(row, value));
    rows.append(row);
  });
}

function exportPracticeReport() {
  const currentClass = classes.find(item => item.id === selectedClassId);
  if (!currentClass) {
    showToast('Select a class before exporting practice evidence.', true);
    return;
  }
  const classAssignments = assignments.filter(item => item.class_id === currentClass.id);
  const assignmentById = new Map(classAssignments.map(item => [item.id, item]));
  const submissions = assignmentSubmissions
    .filter(item => assignmentById.has(item.assignment_id))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  if (!submissions.length) {
    showToast('There are no submitted attempts to export for this class.');
    return;
  }

  const csvCell = value => {
    let text = String(value ?? '');
    if (/^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  const header = ['Learner label', 'Assignment', 'Simulator activity', 'Attempt status', 'Duration seconds', 'Stars', 'Simulator score', 'Competition zone practice points', 'Competition zone events', 'Robot inspection result', 'Measured robot length mm', 'Measured robot width mm', 'Measured robot height mm', 'Measured wheel diameter mm', 'Measured robot weight g', 'Complete build confirmed by student', 'Student reflection', 'Coach feedback', 'Coach review status', 'Submitted at'];
  const lines = [header, ...submissions.map(submission => {
    const learner = learners.find(item => item.student_id === submission.student_id);
    const assignment = assignmentById.get(submission.assignment_id);
    const inspection = sanitizeRobotInspectionSnapshot(submission.robot_inspection);
    const zoneEvents = Array.isArray(submission.competition_pack_score_events)
      ? submission.competition_pack_score_events.slice(0, 100).filter(event => event && typeof event === 'object')
          .map(event => `${String(event.zoneName || 'Scoring zone').slice(0, 80)}: ${String(event.action || 'Zone event').slice(0, 160)} (+${Number.isInteger(event.points) ? event.points : 0})`)
          .join('; ')
      : '';
    return [
      learner?.display_name || 'Student label unavailable',
      assignment?.title || 'Assignment',
      submission.challenge_title,
      submission.attempt_status,
      submission.duration_sec,
      submission.stars,
      submission.score,
      submission.competition_pack_score,
      zoneEvents,
      inspection ? robotInspectionStatusLabels[inspection.status] : '',
      inspection?.measuredMm.length,
      inspection?.measuredMm.width,
      inspection?.measuredMm.height,
      inspection?.measuredMm.wheelDiameter,
      inspection?.measuredWeightG,
      inspection ? (inspection.completeBuildConfirmed ? 'Yes' : 'No') : '',
      submission.student_note,
      submission.coach_feedback,
      submission.reviewed_at ? 'Reviewed' : 'Awaiting review',
      submission.created_at
    ];
  })].map(line => line.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${lines}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${currentClass.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'class'}-practice-evidence.csv`;
  link.click();
  URL.revokeObjectURL(url);
  showToast(`Exported ${submissions.length} submitted practice attempt${submissions.length === 1 ? '' : 's'}.`);
}

function appendStudentSubmissionSummary(item, submissions) {
  if (!submissions.length) return;
  const latest = [...submissions].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  const status = document.createElement('p');
  status.className = 'student-submission-status';
  status.textContent = `${submissions.length} simulator attempt${submissions.length === 1 ? '' : 's'} submitted. Latest: ${formatPracticeAttempt(latest)}.`;
  item.append(status);
  if (latest.reviewed_at) {
    const feedback = document.createElement('p');
    feedback.className = 'student-coach-feedback';
    feedback.textContent = latest.coach_feedback || 'Your coach reviewed this attempt.';
    item.append(feedback);
  } else {
    const waiting = document.createElement('p');
    waiting.className = 'field-hint';
    waiting.textContent = 'Your coach has not reviewed the latest attempt yet.';
    item.append(waiting);
  }
}

function appendStudentWrittenWork(item, assignment) {
  const responses = studentTextSubmissions
    .filter(submission => submission.assignment_id === assignment.id)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));

  responses.forEach((submission, index) => {
    const message = document.createElement('article');
    message.className = 'student-submission-status';
    const heading = document.createElement('strong');
    heading.textContent = `Your written work · ${index + 1}`;
    const response = document.createElement('p');
    response.textContent = submission.response_text;
    message.append(heading, response);
    if (submission.reviewed_at) {
      const feedback = document.createElement('p');
      feedback.className = 'student-coach-feedback';
      feedback.textContent = submission.coach_feedback || 'Your coach reviewed this work.';
      message.append(feedback);
    } else {
      const waiting = document.createElement('p');
      waiting.className = 'field-hint';
      waiting.textContent = 'Waiting for your coach’s feedback.';
      message.append(waiting);
    }
    item.append(message);
  });

  const responseLabel = document.createElement('label');
  responseLabel.className = 'field student-attempt-note';
  responseLabel.append(document.createTextNode('Submit written work or message your coach'));
  const responseInput = document.createElement('textarea');
  responseInput.dataset.writtenResponseInput = 'true';
  responseInput.rows = 3;
  responseInput.maxLength = 5000;
  responseInput.placeholder = 'Share your answer, what you tried, or a question for your coach.';
  responseLabel.append(responseInput);
  const submitButton = document.createElement('button');
  submitButton.type = 'button';
  submitButton.className = 'button button-primary button-small';
  submitButton.dataset.studentSubmitWrittenAssignment = assignment.id;
  submitButton.textContent = 'Send to coach';
  item.append(responseLabel, submitButton);
}

async function submitStudentWrittenWork(assignmentId, responseInput, button) {
  const assignment = publishedStudentAssignments.find(item => item.id === assignmentId);
  const responseText = String(responseInput.value || '').trim();
  if (!assignment || !studentClassId || !supabase) {
    showError('Join your class again before submitting written work.');
    return;
  }
  if (!responseText) {
    showError('Write a response or message before sending it to your coach.');
    responseInput.focus();
    return;
  }

  button.disabled = true;
  button.textContent = 'Sending…';
  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    const student = sessionData.session?.user;
    if (!student?.is_anonymous) throw new Error('Your student session expired. Join the class again from this browser.');
    const { error } = await supabase.from('assignment_text_submissions').insert({
      assignment_id: assignmentId,
      student_id: student.id,
      response_text: responseText.slice(0, 5000)
    });
    if (error) throw error;
    await loadPublishedAssignments(studentClassId, studentClassLabel);
    showToast('Your work was sent to your teacher or coach.');
  } catch (error) {
    showError(`Could not send your work: ${error.message}`);
    button.disabled = false;
    button.textContent = 'Send to coach';
  }
}

async function submitStudentPracticeAttempts(assignmentId, noteInput, button) {
  const assignment = publishedStudentAssignments.find(item => item.id === assignmentId);
  if (!assignment || !studentClassId || !supabase) {
    showError('Join your class again before submitting practice evidence.');
    return;
  }
  const challengeId = Number(assignment.simulator_challenge_id);
  const alreadySubmitted = new Set(studentSubmissions
    .filter(item => item.assignment_id === assignmentId)
    .map(item => item.simulator_attempt_id));
  const attempts = readLocalPracticeAttempts().filter(attempt =>
    attempt.assignmentId === assignmentId
    && Number(attempt.challengeId) === challengeId
    && ['completed', 'abandoned', 'interrupted'].includes(attempt.status)
    && attempt.id.length <= 80
    && !alreadySubmitted.has(attempt.id)
  );
  if (!attempts.length) {
    showToast('There are no unsent runs for this assignment in this browser.');
    await loadPublishedAssignments(studentClassId, studentClassLabel);
    return;
  }

  button.disabled = true;
  button.textContent = `Submitting ${attempts.length} attempt${attempts.length === 1 ? '' : 's'}…`;
  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    const student = sessionData.session?.user;
    if (!student) throw new Error('Your student session expired. Join the class again from this browser.');
    const note = String(noteInput.value || '').trim().slice(0, 2000);
    const rows = attempts.map(attempt => {
      const validDate = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
      const duration = Number.isInteger(attempt.durationSec) ? Math.max(0, Math.min(86400, attempt.durationSec)) : null;
      const stars = Number.isInteger(attempt.stars) ? Math.max(0, Math.min(3, attempt.stars)) : 0;
      const score = Number.isInteger(attempt.score) && attempt.score >= 0 ? attempt.score : null;
      const packScore = Number.isInteger(attempt.competitionPackScore) && attempt.competitionPackScore >= 0
        ? attempt.competitionPackScore : null;
      const packScoreEvents = (Array.isArray(attempt.competitionPackScoreEvents) ? attempt.competitionPackScoreEvents : [])
        .slice(0, 100)
        .filter(event => event && typeof event === 'object')
        .map(event => ({
          action: String(event.action || 'Zone event').slice(0, 160),
          zoneName: String(event.zoneName || 'Scoring zone').slice(0, 80),
          points: Number.isInteger(event.points) && event.points >= 0 ? Math.min(event.points, 100000) : 0
        }));
      const robotInspection = sanitizeRobotInspectionSnapshot(attempt.robotInspection);
      return {
        assignment_id: assignmentId,
        student_id: student.id,
        simulator_attempt_id: attempt.id,
        challenge_id: challengeId,
        challenge_title: String(attempt.challengeTitle || 'Simulator challenge').slice(0, 160),
        attempt_status: attempt.status,
        duration_sec: duration,
        stars,
        score,
        competition_pack_score: packScore,
        competition_pack_score_events: packScoreEvents,
        robot_inspection: robotInspection,
        started_at: validDate(attempt.startedAt),
        ended_at: validDate(attempt.endedAt),
        student_note: note
      };
    });
    const { error } = await supabase.from('assignment_submissions').insert(rows);
    if (error) throw error;
    await loadPublishedAssignments(studentClassId, studentClassLabel);
    showToast(`Submitted ${rows.length} simulator attempt${rows.length === 1 ? '' : 's'} to your teacher or coach.`);
  } catch (error) {
    if (error.code === '23505') {
      try {
        await loadPublishedAssignments(studentClassId, studentClassLabel);
        showToast('Those simulator attempts were already submitted. Your coach can see them.');
      } catch (refreshError) {
        showError(`The attempts may already be submitted. Refresh failed: ${refreshError.message}`);
      }
      return;
    }
    showError(`Could not submit practice attempts: ${error.message}`);
    button.disabled = false;
    button.textContent = `Submit ${attempts.length} attempt${attempts.length === 1 ? '' : 's'} to coach`;
  }
}

async function loadPublishedAssignments(classId, className) {
  const { data, error } = await supabase
    .from('assignments')
    .select('id,title,description,due_at,simulator_challenge_id,competition_pack_snapshot')
    .eq('class_id', classId)
    .eq('status', 'published')
    .order('due_at', { ascending: true });
  if (error) throw error;

  studentClassId = classId;
  studentClassLabel = className;
  publishedStudentAssignments = data;
  cacheStudentCompetitionPacks(data);
  const assignmentIds = data.map(item => item.id);
  if (assignmentIds.length) {
    const { data: submissions, error: submissionsError } = await supabase
      .from('assignment_submissions')
      .select('id,assignment_id,simulator_attempt_id,attempt_status,duration_sec,stars,score,competition_pack_score,competition_pack_score_events,robot_inspection,student_note,coach_feedback,reviewed_at,created_at')
      .in('assignment_id', assignmentIds)
      .order('created_at', { ascending: false });
    if (submissionsError) throw submissionsError;
    studentSubmissions = submissions;
    const { data: textSubmissions, error: textSubmissionsError } = await supabase
      .from('assignment_text_submissions')
      .select('id,assignment_id,student_id,response_text,coach_feedback,reviewed_at,reviewed_by,created_at')
      .in('assignment_id', assignmentIds)
      .order('created_at', { ascending: true });
    if (textSubmissionsError) throw textSubmissionsError;
    studentTextSubmissions = textSubmissions;
  } else {
    studentSubmissions = [];
    studentTextSubmissions = [];
  }

  const localAttempts = readLocalPracticeAttempts();
  studentClassName.textContent = className;
  studentAssignmentList.replaceChildren();
  if (data.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-note';
    empty.textContent = 'Your teacher has not published any assignments for this class yet.';
    studentAssignmentList.append(empty);
  } else {
    data.forEach(assignment => {
      const item = document.createElement('li');
      item.className = 'student-assignment-item';
      const title = document.createElement('strong');
      title.textContent = assignment.title;
      const dueDate = document.createElement('div');
      dueDate.className = 'table-meta';
      dueDate.textContent = assignment.due_at ? `Due ${formatDueDate(assignment.due_at)}` : 'No due date';
      item.append(title, dueDate);
      if (assignment.description) {
        const description = document.createElement('p');
        description.textContent = assignment.description;
        item.append(description);
      }
      const packCompatibilityError = assignment.competition_pack_snapshot
        ? getCompetitionPackPracticeError(assignment.simulator_challenge_id, assignment.competition_pack_snapshot)
        : '';
      if (assignment.competition_pack_snapshot) {
        appendStudentCompetitionPack(item, assignment.competition_pack_snapshot);
        if (packCompatibilityError) {
          const packWarning = document.createElement('p');
          packWarning.className = 'pack-error';
          packWarning.textContent = `This pack is shown as a reference only. ${packCompatibilityError} Ask your coach to update the assignment.`;
          item.append(packWarning);
        }
      }
      const activity = simulatorActivities.find(candidate => candidate.id === assignment.simulator_challenge_id);
      if (activity) {
        const links = document.createElement('div');
        links.className = 'join-code-actions';
        const simulators = assignment.competition_pack_snapshot && !packCompatibilityError
          ? [{ path: 'upgrade2.html', label: 'Practice with assigned field reference' }]
          : [
              { path: 'index.html', label: 'Open main simulator' },
              { path: 'upgrade2.html', label: 'Open advanced simulator' }
            ];
        simulators.forEach(simulator => {
          const url = new URL(simulator.path, window.location.href);
          url.searchParams.set('challenge', String(activity.id));
          url.searchParams.set('assignment', assignment.id);
          const link = document.createElement('a');
          link.className = 'button button-small';
          link.href = url.toString();
          link.target = '_blank';
          link.rel = 'noopener';
          link.textContent = simulator.label;
          links.append(link);
        });
        item.append(links);

        const assignmentSubmissions = studentSubmissions.filter(submission => submission.assignment_id === assignment.id);
        const submittedAttemptIds = new Set(assignmentSubmissions.map(submission => submission.simulator_attempt_id));
        const unsentAttempts = localAttempts.filter(attempt => attempt.assignmentId === assignment.id
          && Number(attempt.challengeId) === activity.id
          && ['completed', 'abandoned', 'interrupted'].includes(attempt.status)
          && !submittedAttemptIds.has(attempt.id));
        const attemptNote = document.createElement('label');
        attemptNote.className = 'field student-attempt-note';
        attemptNote.append(document.createTextNode('Reflection for your coach (optional)'));
        const noteInput = document.createElement('textarea');
        noteInput.rows = 2;
        noteInput.maxLength = 2000;
        noteInput.placeholder = 'What did you test or change?';
        attemptNote.append(noteInput);

        if (unsentAttempts.length) {
          item.append(attemptNote);
          const submitButton = document.createElement('button');
          submitButton.type = 'button';
          submitButton.className = 'button button-primary button-small';
          submitButton.dataset.studentSubmitAssignment = assignment.id;
          submitButton.textContent = `Submit ${unsentAttempts.length} attempt${unsentAttempts.length === 1 ? '' : 's'} to coach`;
          item.append(submitButton);
        } else if (!assignmentSubmissions.length) {
          const help = document.createElement('p');
          help.className = 'field-hint';
          help.textContent = 'Complete or exit this mission from one of the simulator links. The run is saved in this browser; return here to submit it to your coach.';
          item.append(help);
        }
        appendStudentSubmissionSummary(item, assignmentSubmissions);
      } else {
        const help = document.createElement('p');
        help.className = 'field-hint';
        help.textContent = 'This assignment accepts written work or a message to your coach.';
        item.append(help);
      }
      appendStudentWrittenWork(item, assignment);
      studentAssignmentList.append(item);
    });
  }
  studentAssignmentArea.hidden = false;
}

populateSimulatorActivities();

workspacePicker.addEventListener('click', event => {
  if (event.target.closest('[data-workspace-retry]')) {
    if (currentUser) setAuthenticatedView(currentUser);
    return;
  }
  const openButton = event.target.closest('[data-workspace-open]');
  if (openButton) {
    openClientWorkspace(openButton.dataset.workspaceOpen);
    return;
  }
  if (event.target.closest('[data-workspace-create]')) {
    resetClassEditor();
    openDialog('class-dialog');
  }
});

document.querySelectorAll('.nav-item[data-page], [data-page-link]').forEach(button => {
  button.addEventListener('click', () => showPage(button.dataset.page || button.dataset.pageLink));
});

document.querySelectorAll('[data-action="invite"]').forEach(button => {
  if (button.id === 'account-action') return;
  button.addEventListener('click', () => {
    if (button.dataset.action === 'signout') return;
    openInviteDialog();
  });
});
document.querySelectorAll('[data-action="assignment"]').forEach(button => {
  button.addEventListener('click', () => {
    if (supabase && currentUser && classes.length === 0) {
      showToast('Create a class before adding an assignment.');
      openDialog('class-dialog');
      return;
    }
    const form = document.getElementById('assignment-form');
    resetAssignmentEditor();
    openDialog('assignment-dialog');
  });
});
curriculumSearch?.addEventListener('input', renderCurriculumLibrary);
curriculumCategory?.addEventListener('change', renderCurriculumLibrary);
curriculumActivities?.addEventListener('click', event => {
  const button = event.target.closest('button[data-curriculum-assign]');
  if (button) openActivityAssignment(button.dataset.curriculumAssign);
});
document.querySelectorAll('[data-action="class"]').forEach(button => {
  button.addEventListener('click', () => {
    resetClassEditor();
    openDialog('class-dialog');
  });
});
document.querySelectorAll('[data-action="learner"]').forEach(button => {
  button.addEventListener('click', () => {
    if (supabase && currentUser && classes.length === 0) {
      showToast('Create a class before adding a learner label.');
      openDialog('class-dialog');
      return;
    }
    openDialog('learner-dialog');
  });
});
document.querySelectorAll('[data-action="toast"]').forEach(button => {
  button.addEventListener('click', () => showToast(button.dataset.message || 'This action is a prototype only.'));
});
document.querySelectorAll('[data-action="export"]').forEach(button => {
  button.addEventListener('click', () => {
    if (document.body.dataset.mode === 'live') {
      exportPracticeReport();
      return;
    }
    const csv = [
      'skill,demonstrated_sample',
      'Plan an algorithm,78%',
      'Use sensor data,64%',
      'Test and debug,52%',
      'Explain a design,69%'
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'classroom-prototype-sample-report.csv';
    link.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded illustrative sample data, not a real class report.');
  });
});

accountAction.addEventListener('click', async event => {
  const action = event.currentTarget.dataset.action;
  if (action === 'guest-exit' || (action === 'sign-in' && guestMode)) {
    exitGuestDemo();
    if (isConfigured) document.getElementById('auth-email').focus({ preventScroll: true });
    return;
  }
  if (action === 'sign-in') {
    if (!isConfigured) {
      showError(clientConfigError || 'Connect Supabase to sign in with an educator account.');
      return;
    }
    authGate.hidden = false;
    workspace.hidden = true;
    authGate.scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.getElementById('auth-email').focus({ preventScroll: true });
    return;
  }
  if (action === 'setup-required') {
    showError(clientConfigError || 'Connect Supabase to use an educator account.');
    return;
  }
  if (action === 'invite') {
    if (supabase && currentUser && classes.length === 0) {
      showToast('Create a class before sharing a student join link.');
      openDialog('class-dialog');
      return;
    }
    openInviteDialog();
    return;
  }
  if (action !== 'signout') return;
  if (!supabase) return;
  try {
    const { error } = await supabase.auth.signOut();
    if (error) showError(`Could not sign out: ${error.message}`);
  } catch (error) {
    showError(`Could not sign out: ${error.message}`);
  }
});

document.querySelectorAll('[data-close-dialog]').forEach(button => {
  button.addEventListener('click', () => button.closest('dialog').close());
});
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
});

document.getElementById('invite-form').addEventListener('submit', submitInvite);
inviteClassSelect.addEventListener('change', () => {
  inviteLinkPanel.hidden = true;
  updateInviteLinkAvailability();
});
document.getElementById('assignment-form').addEventListener('submit', submitAssignment);
document.getElementById('class-form').addEventListener('submit', submitClass);
document.getElementById('learner-form').addEventListener('submit', submitLearner);
studentJoinForm.addEventListener('submit', submitStudentJoin);
studentAssignmentList.addEventListener('click', event => {
  const writtenButton = event.target.closest('button[data-student-submit-written-assignment]');
  if (writtenButton) {
    const assignmentItem = writtenButton.closest('.student-assignment-item');
    const responseInput = assignmentItem.querySelector('[data-written-response-input]');
    submitStudentWrittenWork(writtenButton.dataset.studentSubmitWrittenAssignment, responseInput, writtenButton);
    return;
  }
  const button = event.target.closest('button[data-student-submit-assignment]');
  if (!button) return;
  const assignmentItem = button.closest('.student-assignment-item');
  const noteInput = assignmentItem.querySelector('textarea');
  submitStudentPracticeAttempts(button.dataset.studentSubmitAssignment, noteInput, button);
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !studentClassId) return;
  loadPublishedAssignments(studentClassId, studentClassLabel).catch(error => {
    showError(`Could not refresh practice submissions: ${error.message}`);
  });
});
authForm.addEventListener('submit', submitAuth);
authModeToggle.addEventListener('click', () => {
  setAuthMode(authMode === 'sign-in' ? 'sign-up' : 'sign-in');
});
guestDemoButton.addEventListener('click', enterGuestDemo);

const competitionPackForm = document.getElementById('competition-pack-form');
const competitionPackDrafts = document.getElementById('competition-pack-drafts');
const competitionPackFormError = document.getElementById('competition-pack-form-error');
const competitionFieldObjectList = document.getElementById('competition-field-object-list');
const competitionPackSaveButton = document.getElementById('competition-pack-save');
const competitionPackCancelEdit = document.getElementById('competition-pack-cancel-edit');
const competitionReviewPanel = document.getElementById('competition-review-panel');
const competitionReviewNote = document.getElementById('competition-review-note');
const competitionReviewPending = document.getElementById('competition-review-pending');
const competitionReviewHistory = document.getElementById('competition-review-history');
const competitionReviewRefresh = document.getElementById('competition-review-refresh');
let competitionFieldObjects = [];
let editingCompetitionPackId = null;
let sharedCompetitionPackDrafts = null;
let competitionPackReviewRequests = [];
let competitionPackReviewStorageAvailable = false;
let competitionPackReviewerAccessAvailable = false;
let isCompetitionPackReviewer = false;

function parsePackLines(value, mapper, label) {
  return value.split('\n').map(line => line.trim()).filter(Boolean).map((line, index) => {
    const parts = line.split('|').map(part => part.trim());
    const parsed = mapper(parts);
    if (!parsed) throw new Error(`${label}, line ${index + 1}, is not in the requested format.`);
    return parsed;
  });
}

function renderCompetitionFieldPreview() {
  const widthInput = competitionPackForm.elements.fieldWidthMm;
  const depthInput = competitionPackForm.elements.fieldDepthMm;
  const width = Math.max(1, Number(widthInput.value) || 2400);
  const depth = Math.max(1, Number(depthInput.value) || 2400);
  const preview = document.getElementById('competition-field-preview');
  const boundary = document.getElementById('competition-field-boundary');
  const grid = document.getElementById('competition-field-grid');
  const elements = document.getElementById('competition-field-elements');
  const status = document.getElementById('competition-field-preview-status');
  const namespace = 'http://www.w3.org/2000/svg';
  preview.setAttribute('viewBox', `0 0 ${width} ${depth}`);
  boundary.setAttribute('width', String(width));
  boundary.setAttribute('height', String(depth));
  boundary.setAttribute('stroke-width', String(Math.max(4, Math.min(width, depth) * 0.008)));
  grid.replaceChildren();
  elements.replaceChildren();
  for (let index = 1; index < 4; index += 1) {
    const vertical = document.createElementNS(namespace, 'line');
    vertical.setAttribute('x1', String(width * index / 4));
    vertical.setAttribute('x2', String(width * index / 4));
    vertical.setAttribute('y1', '0');
    vertical.setAttribute('y2', String(depth));
    vertical.setAttribute('stroke', '#d8e0e9');
    vertical.setAttribute('stroke-width', String(Math.max(2, Math.min(width, depth) * 0.002)));
    const horizontal = document.createElementNS(namespace, 'line');
    horizontal.setAttribute('x1', '0');
    horizontal.setAttribute('x2', String(width));
    horizontal.setAttribute('y1', String(depth * index / 4));
    horizontal.setAttribute('y2', String(depth * index / 4));
    horizontal.setAttribute('stroke', '#d8e0e9');
    horizontal.setAttribute('stroke-width', String(Math.max(2, Math.min(width, depth) * 0.002)));
    grid.append(vertical, horizontal);
  }

  let drawn = 0;
  let invalid = 0;
  competitionFieldObjects.forEach((object, index) => {
    const { name } = object;
    const x = Number(object.x);
    const y = Number(object.y);
    const objectWidth = Number(object.width);
    const objectDepth = Number(object.depth);
    if (!name?.trim() || [x, y, objectWidth, objectDepth].some(value => !Number.isFinite(value)) || x < 0 || y < 0 || objectWidth <= 0 || objectDepth <= 0) {
      invalid += 1;
      return;
    }
    const outside = x + objectWidth > width || y + objectDepth > depth;
    const kind = FIELD_OBJECT_KINDS.includes(object.kind) ? object.kind : 'reference';
    const color = ({
      start_zone: '#bfdbfe',
      scoring_zone: '#bbf7d0',
      barrier: '#fecaca',
      prop: '#fde68a',
      reference: '#e2e8f0'
    })[kind];
    const rect = document.createElementNS(namespace, 'rect');
    rect.setAttribute('x', String(x));
    rect.setAttribute('y', String(y));
    rect.setAttribute('width', String(objectWidth));
    rect.setAttribute('height', String(objectDepth));
    rect.setAttribute('rx', String(Math.min(objectWidth, objectDepth) * 0.04));
    rect.setAttribute('fill', outside ? '#fee2e2' : color);
    rect.setAttribute('stroke', outside ? '#b42318' : '#43516a');
    rect.setAttribute('stroke-width', String(Math.max(3, Math.min(width, depth) * 0.004)));
    const label = document.createElementNS(namespace, 'text');
    label.setAttribute('x', String(x + objectWidth / 2));
    label.setAttribute('y', String(y + objectDepth / 2));
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('dominant-baseline', 'middle');
    label.setAttribute('font-size', String(Math.max(20, Math.min(width, depth) * 0.035)));
    label.setAttribute('font-family', 'system-ui, sans-serif');
    label.setAttribute('fill', '#243247');
    label.textContent = name;
    elements.append(rect, label);
    drawn += 1;
    if (outside) invalid += 1;
  });
  status.textContent = invalid
    ? `${drawn} object(s) shown. ${invalid} line(s) need correction; every object must fit within ${width} × ${depth} mm.`
    : competitionFieldObjects.length ? `${drawn} field object(s) shown to scale on a ${width} × ${depth} mm field.`
      : `Previewing a ${width} × ${depth} mm field. Add objects to see them here.`;
  status.style.color = invalid ? '#8a2117' : '';
}

function renderCompetitionFieldObjectEditor() {
  competitionFieldObjectList.replaceChildren();
  if (!competitionFieldObjects.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-note';
    empty.textContent = 'No field objects added yet.';
    competitionFieldObjectList.append(empty);
    return;
  }
  competitionFieldObjects.forEach((object, index) => {
    const row = document.createElement('div');
    row.className = 'field-object-row';
    [['name', 'Name', 'text'], ['x', 'X (mm)', 'number'], ['y', 'Y (mm)', 'number'], ['width', 'Width (mm)', 'number'], ['depth', 'Depth (mm)', 'number']].forEach(([key, label, type]) => {
      const field = document.createElement('label');
      field.className = 'field';
      field.textContent = label;
      const input = document.createElement('input');
      input.type = type;
      input.dataset.objectField = key;
      input.value = object[key] ?? '';
      if (type === 'number') {
        input.min = '0';
        input.step = '1';
      } else input.maxLength = 80;
      field.append(input);
      row.append(field);
    });
    const kindField = document.createElement('label');
    kindField.className = 'field';
    kindField.textContent = 'Type';
    const kindSelect = document.createElement('select');
    kindSelect.dataset.objectField = 'kind';
    const kindLabels = {
      reference: 'Reference marker',
      barrier: 'Barrier / wall',
      scoring_zone: 'Scoring zone',
      start_zone: 'Start zone',
      prop: 'Field prop'
    };
    FIELD_OBJECT_KINDS.forEach(kind => {
      const option = document.createElement('option');
      option.value = kind;
      option.textContent = kindLabels[kind];
      kindSelect.append(option);
    });
    kindSelect.value = FIELD_OBJECT_KINDS.includes(object.kind) ? object.kind : 'reference';
    kindField.append(kindSelect);
    row.insertBefore(kindField, row.children[1] || null);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'button button-small';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove ${object.name || `field object ${index + 1}`}`);
    remove.addEventListener('click', () => {
      competitionFieldObjects.splice(index, 1);
      renderCompetitionFieldObjectEditor();
      renderCompetitionFieldPreview();
    });
    row.append(remove);
    competitionFieldObjectList.append(row);
  });
}

function syncCompetitionFieldObjects() {
  competitionFieldObjects = [...competitionFieldObjectList.querySelectorAll('.field-object-row')].map(row => {
    const value = key => row.querySelector(`[data-object-field="${key}"]`).value;
    return {
      name: value('name').trim(),
      kind: value('kind') || 'reference',
      x: value('x') === '' ? '' : Number(value('x')),
      y: value('y') === '' ? '' : Number(value('y')),
      width: value('width') === '' ? '' : Number(value('width')),
      depth: value('depth') === '' ? '' : Number(value('depth'))
    };
  });
}

function renderCompetitionPackDrafts() {
  competitionPackDrafts.replaceChildren();
  const drafts = guestMode
    ? guestCompetitionPackDrafts
    : supabase && currentUser && sharedCompetitionPackDrafts !== null
      ? sharedCompetitionPackDrafts
      : [];
  if (!drafts.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-note';
    empty.textContent = 'No competition drafts yet. Create one to describe a field and its rules.';
    competitionPackDrafts.append(empty);
    return;
  }
  drafts.forEach(pack => {
    const card = document.createElement('article');
    card.className = 'card card-pad';
    const title = document.createElement('h3');
    title.textContent = pack.name;
    const summary = document.createElement('p');
    summary.className = 'empty-note';
    const storageLabel = '';
    summary.textContent = `${pack.region || 'Region not specified'} · ${pack.season} · ${pack.field.widthMm} × ${pack.field.depthMm} mm · Revision ${pack.revision || 1} · Draft, not verified${storageLabel}`;
    const revision = pack.revision || 1;
    const reviewRequest = competitionPackReviewRequests.find(item => item.competition_pack_id === pack.id && item.pack_revision === revision);
    if (reviewRequest) summary.textContent += ` · Review: ${reviewRequest.status.replace('_', ' ')}`;
    const reviewNotes = document.createElement('p');
    reviewNotes.className = 'field-hint';
    const noteParts = [];
    if (reviewRequest?.reviewer_notes) noteParts.push(`Reviewer notes: ${reviewRequest.reviewer_notes}`);
    if (reviewRequest?.status === 'changes_requested') noteParts.push('Edit and save a new revision to resubmit it.');
    if (reviewRequest?.status === 'approved') noteParts.push('This revision is reviewed but remains unpublished.');
    reviewNotes.textContent = noteParts.join(' ');
    const actions = document.createElement('div');
    actions.className = 'heading-actions';
    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'button button-small';
    editButton.textContent = 'Edit draft';
    editButton.addEventListener('click', () => editCompetitionPackDraft(pack));
    const exportButton = document.createElement('button');
    exportButton.type = 'button';
    exportButton.className = 'button button-small';
    exportButton.textContent = 'Export review package';
    exportButton.addEventListener('click', () => exportCompetitionPack(pack));
    actions.append(editButton, exportButton);
    if (sharedCompetitionPackDrafts !== null && competitionPackReviewStorageAvailable && !pack.localOnly && !reviewRequest) {
      const submitButton = document.createElement('button');
      submitButton.type = 'button';
      submitButton.className = 'button button-small';
      submitButton.textContent = 'Submit revision for review';
      submitButton.addEventListener('click', () => submitCompetitionPackForReview(pack, submitButton));
      actions.append(submitButton);
    }
    if (pack.localOnly && supabase && currentUser) {
      const syncButton = document.createElement('button');
      syncButton.type = 'button';
      syncButton.className = 'button button-small';
      syncButton.textContent = 'Edit to sync to teacher account';
      syncButton.addEventListener('click', () => editCompetitionPackDraft(pack));
      actions.append(syncButton);
    }
    card.append(title, summary);
    if (reviewNotes.textContent) card.append(reviewNotes);
    card.append(actions);
    competitionPackDrafts.append(card);
  });
}

function appendReviewList(parent, title, values, formatValue = value => value) {
  const section = document.createElement('section');
  const heading = document.createElement('h4');
  heading.textContent = title;
  section.append(heading);
  if (!Array.isArray(values) || !values.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-note';
    empty.textContent = 'None provided.';
    section.append(empty);
  } else {
    const list = document.createElement('ul');
    values.forEach(value => {
      const item = document.createElement('li');
      item.textContent = formatValue(value);
      list.append(item);
    });
    section.append(list);
  }
  parent.append(section);
}

function createReviewFieldPreview(pack) {
  const field = pack.field || {};
  const width = Number(field.widthMm) > 0 ? Number(field.widthMm) : 2400;
  const depth = Number(field.depthMm) > 0 ? Number(field.depthMm) : 2400;
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${depth}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Submitted ${width} by ${depth} millimeter competition field`);
  svg.style.cssText = 'display:block;width:100%;max-height:260px;margin:10px 0;border:1px solid #d7dee8;border-radius:9px;background:#f5f8fb';
  const boundary = document.createElementNS(namespace, 'rect');
  boundary.setAttribute('width', String(width));
  boundary.setAttribute('height', String(depth));
  boundary.setAttribute('fill', '#f5f8fb');
  boundary.setAttribute('stroke', '#43516a');
  boundary.setAttribute('stroke-width', String(Math.max(4, Math.min(width, depth) * 0.008)));
  svg.append(boundary);
  for (let index = 1; index < 4; index += 1) {
    const vertical = document.createElementNS(namespace, 'line');
    vertical.setAttribute('x1', String(width * index / 4));
    vertical.setAttribute('x2', String(width * index / 4));
    vertical.setAttribute('y1', '0');
    vertical.setAttribute('y2', String(depth));
    vertical.setAttribute('stroke', '#d8e0e9');
    const horizontal = document.createElementNS(namespace, 'line');
    horizontal.setAttribute('x1', '0');
    horizontal.setAttribute('x2', String(width));
    horizontal.setAttribute('y1', String(depth * index / 4));
    horizontal.setAttribute('y2', String(depth * index / 4));
    horizontal.setAttribute('stroke', '#d8e0e9');
    svg.append(vertical, horizontal);
  }
  (Array.isArray(field.elements) ? field.elements : []).forEach(object => {
    const x = Number(object.x);
    const y = Number(object.y);
    const objectWidth = Number(object.width);
    const objectDepth = Number(object.depth);
    if ([x, y, objectWidth, objectDepth].some(value => !Number.isFinite(value)) || x < 0 || y < 0 || objectWidth <= 0 || objectDepth <= 0) return;
    const outside = x + objectWidth > width || y + objectDepth > depth;
    const kind = FIELD_OBJECT_KINDS.includes(object.kind) ? object.kind : 'reference';
    const color = ({
      start_zone: '#bfdbfe',
      scoring_zone: '#bbf7d0',
      barrier: '#fecaca',
      prop: '#fde68a',
      reference: '#e2e8f0'
    })[kind];
    const rect = document.createElementNS(namespace, 'rect');
    rect.setAttribute('x', String(x));
    rect.setAttribute('y', String(y));
    rect.setAttribute('width', String(objectWidth));
    rect.setAttribute('height', String(objectDepth));
    rect.setAttribute('fill', outside ? '#fee2e2' : color);
    rect.setAttribute('stroke', outside ? '#b42318' : '#43516a');
    rect.setAttribute('stroke-width', String(Math.max(3, Math.min(width, depth) * 0.004)));
    const label = document.createElementNS(namespace, 'text');
    label.setAttribute('x', String(x + objectWidth / 2));
    label.setAttribute('y', String(y + objectDepth / 2));
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('dominant-baseline', 'middle');
    label.setAttribute('font-size', String(Math.max(20, Math.min(width, depth) * 0.035)));
    label.setAttribute('font-family', 'system-ui, sans-serif');
    label.setAttribute('fill', '#243247');
    label.textContent = object.name || 'Field object';
    svg.append(rect, label);
  });
  return svg;
}

function renderCompetitionPackReviewCard(request) {
  const pack = request.pack_snapshot || {};
  const card = document.createElement('article');
  card.className = 'card card-pad';
  const title = document.createElement('h3');
  title.textContent = pack.name || 'Competition pack';
  const meta = document.createElement('p');
  meta.className = 'empty-note';
  const submitter = request.teacher_id === currentUser?.id ? 'your own coach account' : `coach account ${String(request.teacher_id || '').slice(0, 8)}`;
  const createdAt = new Date(request.created_at);
  const dateLabel = Number.isNaN(createdAt.valueOf()) ? 'date unavailable' : createdAt.toLocaleString();
  meta.textContent = `Submitted by ${submitter} · Revision ${request.pack_revision} · ${dateLabel} · ${request.status.replace('_', ' ')}`;

  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'Review submitted pack details';
  details.append(summary);
  const field = pack.field || {};
  const fieldMeta = document.createElement('p');
  fieldMeta.textContent = `Field: ${field.widthMm || '—'} × ${field.depthMm || '—'} mm · Match: ${pack.matchDurationSec || '—'} seconds`;
  details.append(fieldMeta, createReviewFieldPreview(pack));
  appendReviewList(details, 'Field objects', field.elements, object => `${object.kind || 'reference'} · ${object.name || 'Object'} · x ${object.x} mm, y ${object.y} mm · ${object.width} × ${object.depth} mm`);
  appendReviewList(details, 'Rules', pack.rules);
  appendReviewList(details, 'Scoring', pack.scoring, item => `${item.action}: ${item.points} points · ${item.trigger}`);
  const constraints = pack.robotConstraints || {};
  appendReviewList(details, 'Robot constraints', [
    constraints.maxWidthMm && `Maximum width: ${constraints.maxWidthMm} mm`,
    constraints.maxLengthMm && `Maximum length: ${constraints.maxLengthMm} mm`,
    constraints.maxHeightMm && `Maximum height: ${constraints.maxHeightMm} mm`,
    constraints.maxWheelDiameterMm && `Maximum wheel diameter: ${constraints.maxWheelDiameterMm} mm`,
    constraints.maxWeightG && `Maximum weight: ${constraints.maxWeightG} g`,
    constraints.notes && `Notes: ${constraints.notes}`
  ].filter(Boolean));
  if (pack.rulesSourceUrl) {
    const source = document.createElement('p');
    source.textContent = 'Rules source: ';
    try {
      const url = new URL(pack.rulesSourceUrl);
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        const link = document.createElement('a');
        link.href = url.toString();
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = url.toString();
        source.append(link);
      } else source.append(document.createTextNode(pack.rulesSourceUrl));
    } catch {
      source.append(document.createTextNode(pack.rulesSourceUrl));
    }
    details.append(source);
  }

  card.append(title, meta, details);
  if (request.status === 'pending' && request.teacher_id === currentUser?.id) {
    const ownNote = document.createElement('p');
    ownNote.className = 'field-hint';
    ownNote.textContent = 'You cannot review a pack submitted from your own coach account.';
    card.append(ownNote);
  } else if (request.status === 'pending') {
    const noteLabel = document.createElement('label');
    noteLabel.className = 'field';
    noteLabel.append(document.createTextNode('Reviewer notes (required when requesting changes)'));
    const noteInput = document.createElement('textarea');
    noteInput.rows = 3;
    noteInput.maxLength = 4000;
    noteInput.placeholder = 'Summarize the decision or list the changes the coach should make.';
    noteLabel.append(noteInput);
    const actions = document.createElement('div');
    actions.className = 'heading-actions';
    actions.style.marginTop = '12px';
    const approve = document.createElement('button');
    approve.type = 'button';
    approve.className = 'button button-primary button-small';
    approve.textContent = 'Approve reviewed pack';
    approve.addEventListener('click', () => reviewCompetitionPackRequest(request, 'approved', noteInput.value, approve));
    const changes = document.createElement('button');
    changes.type = 'button';
    changes.className = 'button button-small';
    changes.textContent = 'Request changes';
    changes.addEventListener('click', () => reviewCompetitionPackRequest(request, 'changes_requested', noteInput.value, changes));
    actions.append(approve, changes);
    card.append(noteLabel, actions);
  } else {
    const decision = document.createElement('p');
    decision.className = 'field-hint';
    const reviewedAt = request.reviewed_at ? new Date(request.reviewed_at).toLocaleString() : 'review date unavailable';
    const reviewer = request.reviewed_by === currentUser?.id ? 'you' : `reviewer ${String(request.reviewed_by || '').slice(0, 8)}`;
    decision.textContent = `Reviewed by ${reviewer} · ${reviewedAt}${request.reviewer_notes ? ` · Notes: ${request.reviewer_notes}` : ''}`;
    card.append(decision);
  }
  return card;
}

function renderCompetitionPackReviewQueue() {
  competitionReviewPanel.hidden = !competitionPackReviewerAccessAvailable || !isCompetitionPackReviewer;
  if (competitionReviewPanel.hidden) return;
  const pending = competitionPackReviewRequests.filter(request => request.status === 'pending');
  const history = competitionPackReviewRequests.filter(request => request.status !== 'pending').slice(0, 20);
  competitionReviewNote.textContent = pending.length
    ? `${pending.length} pack(s) awaiting a decision. Approval records developer review; it does not publish rules or alter simulator scoring.`
    : 'No packs are waiting for review. Recent decisions are listed below.';
  competitionReviewPending.replaceChildren();
  competitionReviewHistory.replaceChildren();
  if (!pending.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-note';
    empty.textContent = 'No pending submissions.';
    competitionReviewPending.append(empty);
  } else pending.forEach(request => competitionReviewPending.append(renderCompetitionPackReviewCard(request)));
  if (!history.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-note';
    empty.textContent = 'No completed reviews yet.';
    competitionReviewHistory.append(empty);
  } else history.forEach(request => competitionReviewHistory.append(renderCompetitionPackReviewCard(request)));
}

async function reviewCompetitionPackRequest(request, status, notes, button) {
  if (!supabase || !currentUser || !isCompetitionPackReviewer) {
    showError('Reviewer access is required to make this decision.');
    return;
  }
  const reviewerNotes = String(notes || '').trim();
  if (status === 'changes_requested' && !reviewerNotes) {
    showError('Add a clear note explaining the changes the coach should make.');
    return;
  }
  if (button) {
    button.disabled = true;
    button.textContent = 'Saving decision…';
  }
  try {
    const { data, error } = await supabase.from('competition_pack_review_requests').update({
      status,
      reviewer_notes: reviewerNotes,
      reviewed_at: new Date().toISOString(),
      reviewed_by: currentUser.id
    }).eq('id', request.id).eq('status', 'pending')
      .select('id,competition_pack_id,teacher_id,pack_revision,pack_snapshot,status,reviewer_notes,created_at,reviewed_at,reviewed_by')
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      showError('This request may already have a decision. Refresh the queue and try again.');
      if (button?.isConnected) {
        button.disabled = false;
        button.textContent = status === 'approved' ? 'Approve reviewed pack' : 'Request changes';
      }
      return;
    }
    competitionPackReviewRequests = competitionPackReviewRequests.map(item => item.id === data.id ? data : item);
    renderCompetitionPackDrafts();
    renderCompetitionPackReviewQueue();
    showToast(status === 'approved' ? 'Pack revision approved after review.' : 'Change request sent to the coach.');
  } catch (error) {
    showError(error.message || 'Could not save the review decision.');
    if (button?.isConnected) {
      button.disabled = false;
      button.textContent = status === 'approved' ? 'Approve reviewed pack' : 'Request changes';
    }
  }
}

function updateCompetitionPackStorageNote(message = '') {
  const note = document.getElementById('competition-pack-storage-note');
  if (message) {
    note.textContent = message;
  } else if (guestMode) {
    note.textContent = 'Guest drafts exist only in this session and disappear when you exit.';
  } else if (supabase && currentUser && sharedCompetitionPackDrafts !== null) {
    note.textContent = 'Shared with your signed-in teacher account. Drafts remain unpublished and unverified.';
  } else {
    note.textContent = 'Saved only in this browser until signed-in shared storage is available. Not published or verified.';
  }
}

async function submitCompetitionPackForReview(pack, submitButton) {
  if (!supabase || !currentUser || sharedCompetitionPackDrafts === null || pack.localOnly) {
    showError('Sign in and save this draft to your teacher account before submitting it for review.');
    return;
  }
  const revision = Number(pack.revision || 1);
  if (competitionPackReviewRequests.some(item => item.competition_pack_id === pack.id && item.pack_revision === revision)) {
    showError('This revision already has a review request. Edit and save a new revision to submit an update.');
    return;
  }

  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = 'Submitting…';
  }
  try {
    const snapshot = pack.storedSnapshot || pack;
    const { data, error } = await supabase.from('competition_pack_review_requests').insert({
      competition_pack_id: pack.id,
      teacher_id: currentUser.id,
      pack_revision: revision,
      pack_snapshot: snapshot
    }).select('id,competition_pack_id,teacher_id,pack_revision,pack_snapshot,status,reviewer_notes,created_at,reviewed_at,reviewed_by').single();
    if (error) throw error;
    competitionPackReviewRequests.unshift(data);
    renderCompetitionPackDrafts();
    renderCompetitionPackReviewQueue();
    showToast(`Revision ${revision} submitted for developer review. Later edits will be a separate revision.`);
  } catch (error) {
    showError(error.message || 'Could not submit this revision for review.');
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = 'Submit revision for review';
    }
  }
}

function editCompetitionPackDraft(pack) {
  editingCompetitionPackId = pack.id;
  const form = competitionPackForm;
  form.elements.name.value = pack.name || '';
  form.elements.season.value = pack.season || '';
  form.elements.region.value = pack.region || '';
  form.elements.rulesSourceUrl.value = pack.rulesSourceUrl || '';
  form.elements.fieldWidthMm.value = pack.field.widthMm;
  form.elements.fieldDepthMm.value = pack.field.depthMm;
  form.elements.matchDurationSec.value = pack.matchDurationSec;
  form.elements.rules.value = (pack.rules || []).join('\n');
  form.elements.scoring.value = (pack.scoring || []).map(item => `${item.action} | ${item.points} | ${item.trigger}${item.zoneName ? ` | ${item.zoneName}` : ''}`).join('\n');
  form.elements.maxWidthMm.value = pack.robotConstraints?.maxWidthMm ?? '';
  form.elements.maxLengthMm.value = pack.robotConstraints?.maxLengthMm ?? '';
  form.elements.maxHeightMm.value = pack.robotConstraints?.maxHeightMm ?? '';
  form.elements.maxWheelDiameterMm.value = pack.robotConstraints?.maxWheelDiameterMm ?? '';
  form.elements.maxWeightG.value = pack.robotConstraints?.maxWeightG ?? '';
  form.elements.robotNotes.value = pack.robotConstraints?.notes || '';
  competitionFieldObjects = (pack.field.elements || []).map(object => ({ ...object }));
  competitionPackSaveButton.textContent = guestMode ? 'Update temporary draft' : supabase && currentUser ? 'Update shared draft' : 'Update local draft';
  competitionPackCancelEdit.hidden = false;
  competitionPackFormError.hidden = true;
  renderCompetitionFieldObjectEditor();
  renderCompetitionFieldPreview();
  form.elements.name.focus();
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetCompetitionPackForm() {
  competitionPackForm.reset();
  competitionFieldObjects = [];
  editingCompetitionPackId = null;
  competitionPackSaveButton.textContent = guestMode ? 'Save temporary draft' : supabase && currentUser ? 'Save to teacher account' : 'Save local draft';
  competitionPackCancelEdit.hidden = true;
  competitionPackFormError.hidden = true;
  competitionPackForm.elements.fieldWidthMm.value = '2400';
  competitionPackForm.elements.fieldDepthMm.value = '2400';
  competitionPackForm.elements.matchDurationSec.value = '120';
  renderCompetitionFieldObjectEditor();
  renderCompetitionFieldPreview();
}

function exportCompetitionPack(pack) {
  const reviewPackage = {
    format: 'mbot2-competition-pack-review',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    reviewStatus: pack.reviewStatus || 'not_submitted',
    pack,
    reviewChecklist: [
      { item: 'Confirm the governing organization and season against the linked official source.', complete: false },
      { item: 'Verify field dimensions, object positions, and robot constraints against the source.', complete: false },
      { item: 'Review each scoring event, penalty, and match-time rule.', complete: false },
      { item: 'Confirm which rules are represented in the simulator; fixed barriers work on square MakeX fields, and linked zone events only detect robot entry.', complete: false }
    ]
  };
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(reviewPackage, null, 2)}\n`], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${pack.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'competition-pack'}-review.json`;
  link.click();
  URL.revokeObjectURL(url);
}

competitionPackForm.addEventListener('submit', async event => {
  event.preventDefault();
  competitionPackFormError.hidden = true;
  try {
    const form = new FormData(competitionPackForm);
    const number = name => form.get(name) ? Number(form.get(name)) : null;
    const pack = {
      schemaVersion: 1,
      id: editingCompetitionPackId || crypto.randomUUID(),
      status: 'draft',
      reviewStatus: 'not_submitted',
      sourceStatus: form.get('rulesSourceUrl') ? 'unverified' : 'not_provided',
      createdAt: (guestMode ? guestCompetitionPackDrafts : sharedCompetitionPackDrafts || []).find(item => item.id === editingCompetitionPackId)?.createdAt || new Date().toISOString(),
      name: String(form.get('name')).trim(),
      season: String(form.get('season')).trim(),
      region: String(form.get('region')).trim(),
      rulesSourceUrl: String(form.get('rulesSourceUrl')).trim(),
      field: {
        widthMm: number('fieldWidthMm'),
        depthMm: number('fieldDepthMm'),
        elements: competitionFieldObjects.map(object => ({ ...object }))
      },
      matchDurationSec: number('matchDurationSec'),
      rules: String(form.get('rules')).split('\n').map(line => line.trim()).filter(Boolean),
      scoring: parsePackLines(String(form.get('scoring')), parts => (parts.length === 3 || parts.length === 4) && parts[0]
        ? { action: parts[0], points: Number(parts[1]), trigger: parts[2].toLowerCase(), ...(parts[3] ? { zoneName: parts[3] } : {}) }
        : null, 'Scoring events'),
      robotConstraints: {
        maxWidthMm: number('maxWidthMm'),
        maxLengthMm: number('maxLengthMm'),
        maxHeightMm: number('maxHeightMm'),
        maxWheelDiameterMm: number('maxWheelDiameterMm'),
        maxWeightG: number('maxWeightG'),
        notes: String(form.get('robotNotes')).trim()
      },
      simulationCoverage: {
        field: 'typed_barriers_on_square_makex',
        scoring: 'explicit_robot_entry_into_linked_zones',
        robot: 'assigned_pack_envelope_and_manual_physical_check_recorded'
      }
    };
    const errors = validateCompetitionPack(pack);
    if (errors.length) throw new Error(errors.join(' '));
    const existingPacks = guestMode ? guestCompetitionPackDrafts : sharedCompetitionPackDrafts || [];
    const previous = existingPacks
      .find(item => item.id === pack.id) || null;
    if (supabase && currentUser) {
      const savedPack = buildCompetitionPackRevision(pack, previous);
      const { error } = await supabase.from('competition_packs').upsert({
        id: savedPack.id,
        teacher_id: currentUser.id,
        name: savedPack.name,
        season: savedPack.season,
        region: savedPack.region,
        status: 'draft',
        schema_version: savedPack.schemaVersion,
        revision: savedPack.revision,
        pack_data: savedPack,
        updated_at: savedPack.updatedAt
      });
      if (error) throw error;
      sharedCompetitionPackDrafts = [savedPack, ...(sharedCompetitionPackDrafts || []).filter(item => item.id !== savedPack.id)];
      if (readCompetitionPackDrafts().some(item => item.id === savedPack.id)) deleteCompetitionPackDraft(savedPack.id);
      updateCompetitionPackStorageNote();
    } else if (guestMode) {
      const savedPack = buildCompetitionPackRevision(pack, previous);
      const existingIndex = guestCompetitionPackDrafts.findIndex(item => item.id === savedPack.id);
      if (existingIndex >= 0) guestCompetitionPackDrafts[existingIndex] = savedPack;
      else guestCompetitionPackDrafts.unshift(savedPack);
    } else {
      const result = saveCompetitionPackDraft(pack);
      if (result.errors.length) throw new Error(result.errors.join(' '));
    }
    resetCompetitionPackForm();
    renderCompetitionPackDrafts();
    showToast(guestMode
      ? 'Temporary guest draft saved for this session only.'
      : supabase && currentUser
      ? 'Draft saved to your teacher account. It is not published or verified.'
      : 'Draft saved in this browser. It has not been submitted for review.');
  } catch (error) {
    competitionPackFormError.textContent = error.message;
    competitionPackFormError.hidden = false;
    competitionPackFormError.scrollIntoView({ behavior: 'smooth', block: 'center' });
    competitionPackFormError.focus({ preventScroll: true });
  }
});

renderCompetitionPackDrafts();
renderCompetitionFieldObjectEditor();
renderCompetitionFieldPreview();
competitionPackForm.addEventListener('input', event => {
  if (event.target.closest('.field-object-row')) {
    syncCompetitionFieldObjects();
    renderCompetitionFieldPreview();
  } else if (['fieldWidthMm', 'fieldDepthMm'].includes(event.target.name)) renderCompetitionFieldPreview();
});
competitionPackForm.addEventListener('change', event => {
  if (event.target.matches('[data-object-field="kind"]')) {
    syncCompetitionFieldObjects();
    renderCompetitionFieldPreview();
  }
});
document.getElementById('competition-add-field-object').addEventListener('click', () => {
  competitionFieldObjects.push({ name: `Object ${competitionFieldObjects.length + 1}`, kind: 'reference', x: 0, y: 0, width: 300, depth: 300 });
  renderCompetitionFieldObjectEditor();
  renderCompetitionFieldPreview();
});
competitionPackCancelEdit.addEventListener('click', resetCompetitionPackForm);
competitionReviewRefresh.addEventListener('click', async () => {
  competitionReviewRefresh.disabled = true;
  try {
    await loadSharedCompetitionPackDrafts();
  } catch (error) {
    showError(error.message || 'Could not refresh the review queue.');
  } finally {
    competitionReviewRefresh.disabled = false;
  }
});

classCards.addEventListener('click', async event => {
  const editButton = event.target.closest('button[data-class-action="edit"]');
  if (editButton) {
    openClassEditor(editButton.dataset.classId);
    return;
  }
  const button = event.target.closest('button[data-join-action]');
  if (!button) return;
  const classItem = classes.find(item => item.id === button.dataset.classId);
  if (!classItem) return;

  if (button.dataset.joinAction === 'copy') {
    try {
      const url = new URL(window.location.pathname, window.location.origin);
      url.searchParams.set('join', '1');
      url.hash = `join=${encodeURIComponent(classItem.join_code)}`;
      await navigator.clipboard.writeText(url.toString());
      showToast('Student join link copied. Share it only with this class.');
    } catch (error) {
      showError(`Could not copy the student join link: ${error.message}`);
    }
    return;
  }

  if (button.dataset.joinAction === 'rotate') {
    if (!window.confirm('Replace this class code? The old link will stop accepting new students. Current learners will remain enrolled.')) return;
    button.disabled = true;
    try {
      const { error } = await supabase.rpc('rotate_class_join_code', { p_class_id: classItem.id });
      if (error) throw error;
      await loadClassroomData(classItem.id);
      showToast('Class code rotated. Share the new link with students.');
    } catch (error) {
      showError(`Could not rotate class code: ${error.message}`);
      button.disabled = false;
    }
  }
});

document.getElementById('assignment-rows').addEventListener('click', async event => {
  const reviewButton = event.target.closest('button[data-assignment-action="review-submissions"]');
  if (reviewButton) {
    openSubmissionReview(reviewButton.dataset.assignmentId);
    return;
  }
  const button = event.target.closest('button[data-assignment-action="toggle-status"]');
  const actionButton = event.target.closest('button[data-assignment-action]');
  if (!actionButton) return;
  const action = actionButton.dataset.assignmentAction;
  if (action === 'edit') {
    openAssignmentEditor(actionButton.dataset.assignmentId);
    return;
  }
  if (action === 'delete') {
    const assignmentToDelete = assignments.find(item => item.id === actionButton.dataset.assignmentId);
    if (!assignmentToDelete) return;
    const warning = guestMode || !supabase || !currentUser
      ? 'Remove this temporary assignment from the current workspace?'
      : 'Delete this assignment? Its student attempts, reflections, and coach feedback will also be permanently deleted.';
    if (!window.confirm(warning)) return;
    if (supabase && currentUser) {
      actionButton.disabled = true;
      try {
        const { error } = await supabase.from('assignments').delete().eq('id', assignmentToDelete.id);
        if (error) throw error;
        await loadClassroomData(assignmentToDelete.class_id);
        showToast('Assignment and its submitted practice evidence were deleted.');
      } catch (error) {
        showError(`Could not delete assignment: ${error.message}`);
        actionButton.disabled = false;
      }
    } else {
      assignments = assignments.filter(item => item.id !== assignmentToDelete.id);
      renderAssignments();
      renderClassCards();
      updateDemoClass();
      showToast('Temporary assignment removed from this workspace.');
    }
    return;
  }
  if (action !== 'toggle-status' || !button) return;
  const assignment = assignments.find(item => item.id === button.dataset.assignmentId);
  if (!assignment) return;

  const status = assignment.status === 'published' ? 'draft' : 'published';
  if (guestMode) {
    assignment.status = status;
    renderAssignments();
    updateDemoClass();
    showToast('Changed only in this guest session. Nothing was saved.');
    return;
  }

  button.disabled = true;
  try {
    const { error } = await supabase.from('assignments').update({ status }).eq('id', assignment.id);
    if (error) throw error;
    await loadClassroomData(assignment.class_id);
    showToast(status === 'published' ? 'Assignment published for this class.' : 'Assignment returned to draft.');
  } catch (error) {
    showError(`Could not update assignment: ${error.message}`);
    button.disabled = false;
  }
});

classSelect.addEventListener('change', () => {
  selectedClassId = classSelect.value;
  if (guestMode) {
    document.getElementById('assignment-class').value = selectedClassId;
    document.getElementById('learner-class').value = selectedClassId;
    updateDemoClass();
    renderAssignments();
    renderLearners();
    return;
  }
  if (!supabase || !currentUser) {
    updateDemoClass();
    return;
  }
  const assignmentSelect = document.getElementById('assignment-class');
  const learnerSelect = document.getElementById('learner-class');
  if (assignmentSelect && selectedClassId) assignmentSelect.value = selectedClassId;
  if (learnerSelect && selectedClassId) learnerSelect.value = selectedClassId;
  updateLiveStats();
  renderAssignments();
  renderLearners();
  renderPracticeReport();
});

if (studentJoinRoute) {
  document.body.dataset.mode = 'student-join';
  document.body.classList.add('auth-locked');
  studentJoin.hidden = false;
  authGate.hidden = true;
  workspace.hidden = true;
  guestDemoButton.hidden = true;
  guestDemoNote.hidden = true;
  const joinCode = joinLinkParams.get('join');
  if (joinCode) {
    studentJoinCode.value = joinCode.toUpperCase();
    window.history.replaceState(null, '', `${window.location.pathname}?join=1`);
  }
  if (!isConfigured) {
    studentJoinError.textContent = clientConfigError || 'Student access is not configured. Ask your teacher to check the classroom setup.';
    document.getElementById('student-join-submit').disabled = true;
  } else {
    restoreStudentWorkspace().catch(error => {
      studentJoinError.textContent = `Could not restore your student session: ${error.message}`;
    });
  }
} else if (isConfigured) {
  document.body.dataset.mode = 'live';
  document.body.classList.add('auth-locked');
  authGate.hidden = false;
  workspace.hidden = true;
  accountAction.textContent = 'Sign in';
  accountAction.dataset.action = 'sign-in';
  accountAction.title = 'Sign in to your educator account';
  accountAction.setAttribute('aria-label', 'Sign in to your educator account');
  guestDemoButton.hidden = true;
  guestDemoNote.hidden = true;
  document.getElementById('mode-notice').textContent =
    'Sign in to load your educator account and saved classroom data.';
  document.getElementById('sample-analytics').hidden = true;
  document.getElementById('live-analytics').hidden = false;
  document.getElementById('sample-reports').hidden = true;
  document.getElementById('live-reports').hidden = false;
  document.getElementById('roster-description').textContent =
    'Pseudonymous learners can join with a class code and submit simulator attempts to published assignments.';
  document.querySelectorAll('.active-class-name').forEach(node => { node.textContent = '—'; });
  classes = [];
  assignments = [];
  learners = [];
  populateClassControls();
  updateLiveStats();
  renderClassCards();
  renderAssignments();
  renderLearners();

  supabase.auth.getSession().then(({ data, error }) => {
    if (error) throw error;
    setAuthenticatedView(data.session?.user ?? null);
  }).catch(error => {
    authError.textContent = `Could not connect to Supabase: ${error.message}`;
    guestDemoButton.hidden = true;
    guestDemoNote.hidden = true;
  });

  supabase.auth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => setAuthenticatedView(session?.user ?? null), 0);
  });
} else if (supabaseUrl || supabaseKey) {
  document.body.dataset.mode = 'configuration-error';
  document.body.classList.add('auth-locked');
  authGate.hidden = false;
  workspace.hidden = true;
  document.getElementById('auth-title').textContent = 'Supabase setup is incomplete';
  document.getElementById('auth-description').textContent =
    clientConfigError || 'Set both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local, then restart the classroom dev server.';
  authForm.hidden = true;
  authModeToggle.hidden = true;
  guestDemoButton.hidden = true;
  guestDemoNote.hidden = true;
  accountAction.textContent = 'Account setup';
  accountAction.dataset.action = 'setup-required';
  accountAction.title = 'Connect Supabase to use a real educator account';
  accountAction.setAttribute('aria-label', 'Connect Supabase to use a real educator account');
} else {
  document.body.dataset.mode = 'configuration-error';
  document.body.classList.add('auth-locked');
  authGate.hidden = false;
  workspace.hidden = true;
  document.getElementById('auth-title').textContent = 'Supabase setup is required';
  document.getElementById('auth-description').textContent =
    'Connect the classroom to its Supabase project before signing in. Demo accounts are disabled.';
  authForm.hidden = true;
  authModeToggle.hidden = true;
  guestDemoButton.hidden = true;
  guestDemoNote.hidden = true;
  classes = [];
  assignments = [];
  learners = [];
  accountAction.textContent = 'Account setup';
  accountAction.dataset.action = 'setup-required';
  accountAction.title = 'Connect Supabase to use a real educator account';
  accountAction.setAttribute('aria-label', 'Connect Supabase to use a real educator account');
}
