# Classroom pilot setup

The classroom page has a Supabase-backed teacher pilot path. It supports teacher email/password accounts, private classes, pseudonymous learner labels, draft and published assignments, anonymous student class-code enrollment, student assignment viewing, written assignment responses, simulator practice submissions, and coach feedback. Simulator attempts can include practice scores for linked competition-pack zones and a student-recorded physical robot inspection. These records are practice evidence, not independently verified competition results. Automatic skill analytics, billing, school integrations, and hardware telemetry are not implemented.

## Run the classroom and advanced simulator in Chrome

1. From the project folder, run `npm install` once, then `npm start`. Leave that terminal running while using the workspace; closing the server makes Chrome report that the site cannot be reached.
2. Open `http://localhost:5173/classroom-prototype.html` for the teacher and coach workspace.
3. Open `http://localhost:5173/student.html` for the student workspace. Students join with a class link or code; their joined class returns on this browser after refresh.
4. Open `http://localhost:5173/upgrade2.html` for the advanced simulator. Select **Challenges** to see the 2026 MakeX division setup.
5. Serve the pages over localhost instead of opening the HTML files directly. The advanced simulator bundles Three.js 0.160.0 locally, and its module scripts need an HTTP origin.


## First release goal

The primary learner is a student practicing for a robotics competition; a teacher or coach sets the task and reviews the work. A successful session lets the coach publish a mission, the student submit written work or run a block program and submit the saved attempt, and the coach review the result and leave feedback. The project includes 2026 guides for Starter Signal Rise V1.2, Spark Smart Terra V1.0-2, Inspire Code Courier V1.2, Challenge Storm Breaker V1.1, and Explorer Strategy Front V1.1. The advanced simulator now offers rulebook setup profiles for divisions whose field and match details could be verified from extractable guide text. It displays the supplied source filename and season. This is a setup reference: mission layouts, prop interactions, official judging, and official competition scoring are not implemented. The Spark guide is image-based and remains unavailable as an applied setup until its values are visually verified. The six built-in MakeX activities remain simplified skill-practice templates.

## Connect a Supabase project

1. Create a Supabase project for the pilot.
2. Apply every SQL migration in `supabase/migrations/` in filename order. The migrations build on one another; applying only the first migration will leave later classroom features unavailable. With the Supabase CLI, link the project and run `supabase db push`. In the SQL Editor, run each migration file in ascending filename order, from `20261204170000_classroom_pilot.sql` through `20261206191449_student_assignment_responses.sql`.
3. In Authentication settings, enable email/password sign-in and configure the allowed redirect URL for your local or deployed classroom page. For real teacher onboarding, configure a production SMTP provider; Supabase's default email service is restricted.
4. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the project's API settings. A publishable/anon key is intended for browser use; **never** use a `service_role` or secret key here.
5. Restart the dev server after changing environment values, then run:

   ```powershell
   npm run classroom:dev
   ```

6. Create a teacher account, confirm its email if requested, sign in, and create a class. Add classroom-approved pseudonymous labels rather than unnecessary student personal information.

Without both environment values, the page stays in demo mode and does not contact Supabase. `npm run classroom:build` builds a deployable multi-page site into `classroom-dist/`, including the teacher workspace, student entry page, both simulator pages, camera pages, simulator CSS, and local CAD assets. Configure the same environment variables and authentication redirect URLs in the eventual hosting provider.

## Enable student class-code enrollment

1. In Supabase Authentication settings, enable anonymous sign-ins.
2. This migration is included in the ordered migration setup above; if you applied only the first migration, run `supabase/migrations/20261204194000_student_class_join.sql` next, then continue applying the remaining migrations in order.
3. Restart the classroom dev server. Teachers can copy a join link from a class card; students open it on their own device and choose a classroom pseudonym.
4. The link allows anyone who has it to enroll in that class. Share it privately and rotate the code if it is exposed. Students can join, appear in the teacher roster, view published assignments, and see their classmates' roster labels.
5. Student sessions are anonymous and tied to the browser. The student workspace remembers the joined class on that browser. Clearing browser data or switching devices loses that session; the student can join again with a current class link or code.

## Publish assignments for students

1. In the teacher workspace, create an assignment as usual, then use **Publish** in its row. Use **Unpublish** to hide it from students and return it to draft.
2. Students who have joined the class can now view published assignments for that class.
3. Students can send a written response or question for any published assignment. For simulator assignments, they can also open the linked mission, return to the student workspace, and submit saved attempts. Coaches can review either type of work and reply with feedback from the assignment row.
4. The teacher's Practice evidence page reads `assignment_submissions` through Supabase and relies on its teacher row-level-security policy. Its CSV uses the migrated simulator result, zone event, robot inspection, student reflection, and coach feedback fields. It does not combine data across classes or create inferred skill scores.

## Link assignments to simulator missions

1. This migration is included in the ordered migration setup above. If you are upgrading an existing project, apply it after the class and assignment migrations, then continue with all later migrations in order.
2. When creating an assignment, optionally select one of the existing 26 simulator activities.
3. After the assignment is published, students can open that mission in either `index.html` or `upgrade2.html`. Simulator attempts are saved in that browser until the student returns to the classroom page and submits them. Competition-pack zone scoring and robot inspection evidence are also student-reported practice records; coaches should verify physical measurements themselves.
4. For pack-based simulator practice, attach a reviewed square field pack to MakeX mission 21–26. In that supported setup, typed barriers become fixed obstacles and linked zone events score once when the robot center enters the named zone. Pack layouts, object handling, and manual scoring outside that subset remain reference-only.

## Competition packs and reviewer access

The later migrations add coach-created competition-pack drafts, a developer review queue, approved pack assignment snapshots, and pack-specific zone practice scoring. Pack review is restricted to accounts explicitly added to `public.competition_pack_reviewers`; see [supabase/REVIEWER_ACCESS.md](supabase/REVIEWER_ACCESS.md) for granting or revoking that access. Review approval records a review decision and does not certify official rules or publish a pack automatically.

## Before using real student data

- Review applicable school, parent/guardian, and jurisdiction privacy requirements; establish retention, deletion, export, backup, and incident-response procedures.
- Before wider student access, enable Supabase Auth CAPTCHA/Turnstile protection and define a retention policy for anonymous accounts and their linked roster records.
- Verify row-level security using separate teacher accounts and confirm neither account can read or alter the other's records.
- Decide how student accounts and consent will work before collecting identifiable information. This pilot only saves pseudonymous roster labels.
- Student-submitted attempts and reflections are visible to the student and the teacher who owns the class. Review the submission policies in the migrations and confirm the data and retention period suit your pilot before enabling student access.
- Test accessibility, school network restrictions, email deliverability, backup restoration, and deployment rollback with a small teacher pilot.
