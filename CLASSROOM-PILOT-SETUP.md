# Classroom pilot setup

The classroom workspace is a React and TypeScript page built around the first release goal in `project defence.txt`: a coach assigns one robotics challenge, a student programs and runs it in the simulator, the run is saved to Supabase, and the coach reviews it with feedback. Teacher accounts, classrooms, assignments, student memberships, practice attempts, and feedback use Supabase. Student access uses a private class code and a classroom pseudonym.

## Run the classroom and advanced simulator in Chrome

1. From the project folder, run `npm install` once, then `npm start`. Leave that terminal running while using the workspace; closing the server makes Chrome report that the site cannot be reached.
2. Open `http://localhost:5173/classroom-workspace.html` for the teacher and coach workspace.
3. Open `http://localhost:5173/student.html` for the student workspace. Students join with a class link or code; their joined class returns on this browser after refresh.
4. Open `http://localhost:5173/upgrade2.html` for the advanced simulator. Select **Challenges** to see the 2026 MakeX division setup.
5. Serve the pages over localhost instead of opening the HTML files directly. The advanced simulator bundles Three.js 0.160.0 locally, and its module scripts need an HTTP origin.


## First release goal

The first release proves one repeatable practice session from assignment through coach feedback. The simulator supports 20 robotics skill challenges and 6 simplified MakeX practice activities. Their results are practice evidence; they are not official competition scores. A specific competition season and rule set can be selected for future work, as the defence document requests.

## Connect a Supabase project

1. Create a Supabase project for the pilot.
2. Apply every SQL migration in `supabase/migrations/` in filename order. The migrations build on one another; applying only the first migration will leave later classroom features unavailable. With the Supabase CLI, link the project and run `supabase db push`. In the SQL Editor, run each migration file in ascending filename order, from `20261204170000_classroom_pilot.sql` through `20261208100000_require_program_evidence.sql`.
3. In Authentication settings, enable email/password sign-in and configure the allowed redirect URL for your local or deployed classroom page. For real teacher onboarding, configure a production SMTP provider; Supabase's default email service is restricted.
4. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the project's API settings. A publishable/anon key is intended for browser use; **never** use a `service_role` or secret key here.
5. Restart the dev server after changing environment values, then run:

   ```powershell
   npm run classroom:dev
   ```

6. Create a teacher account, confirm its email if requested, sign in, and create a class. Add classroom-approved pseudonymous labels rather than unnecessary student personal information.

Both environment values are required. If either is missing, the page shows a setup error and cannot sign in or save classroom data. `npm start` builds the simulator CSS and starts the classroom development server. `npm run build` builds a deployable multi-page site into `classroom-dist/`, including the teacher workspace, student entry page, both simulator pages, camera pages, simulator CSS, and local CAD assets. `npm run classroom:build` is an alias for the same production build. Configure the same environment values and authentication redirect URLs in the eventual hosting provider.

The classroom interface is in `classroom-workspace.tsx`; `npm run typecheck` checks its TypeScript before a production build.

## Enable student class-code enrollment

1. In Supabase Authentication settings, enable anonymous sign-ins.
2. This migration is included in the ordered migration setup above; if you applied only the first migration, run `supabase/migrations/20261204194000_student_class_join.sql` next, then continue applying the remaining migrations in order.
3. Restart the classroom dev server. Teachers can copy a join link from the classroom page; students open it on their own device and choose a classroom pseudonym.
4. The link allows anyone who has it to enroll in that class. Share it privately and rotate the code if it is exposed. Students can join, appear in the teacher roster, view published assignments, and see their classmates' roster labels.
5. Student sessions are anonymous and tied to the browser. The student workspace remembers the joined class on that browser. Clearing browser data or switching devices loses that session; the student can join again with a current class link or code.

## Publish assignments for students

1. In the teacher workspace, create an assignment and use **Assign challenge** to publish it immediately. Use **Pause assignment** to stop new student runs, or **Assign to students** to publish it again.
2. Students who have joined the class can view active assignments, open the linked simulator mission, and submit saved attempts. A submission includes the mBlock blocks captured when the student ran the program, so the coach can inspect the submitted program. Runs stay in that student's browser until submitted; snapshots are limited to 100 blocks and 128 KiB.
3. Coaches review submitted simulator attempts in the classroom page and save written feedback. Students can see their submitted runs and feedback. Paused assignments remain visible to learners who have already submitted work; they cannot launch or submit new runs while paused.
4. Written assignment responses, CSV exports, and a separate practice-evidence page are not part of the current classroom interface. The simulator's scores are student-reported practice evidence, not independently verified competition results.

## Link assignments to simulator missions

1. This migration is included in the ordered migration setup above. If you are upgrading an existing project, apply it after the class and assignment migrations, then continue with all later migrations in order.
2. When creating an assignment, optionally select one of the existing 26 simulator activities.
3. Students launch the selected mission from their assignment. Both simulator pages require a Supabase session; an unauthenticated user is sent to the classroom sign-in page and returned to the simulator afterward. Practice runs are stored under the signed-in student's browser key until they submit them. Competition-pack zone scoring and robot inspection evidence are also student-reported practice records; coaches should verify physical measurements themselves.
4. For pack-based simulator practice, attach a reviewed square field pack to MakeX mission 21–26. In that supported setup, typed barriers become fixed obstacles and linked zone events score once when the robot center enters the named zone. Pack layouts, object handling, and manual scoring outside that subset remain reference-only.

## Competition packs and reviewer access

The later migrations add coach-created competition-pack drafts, a developer review queue, approved pack assignment snapshots, and pack-specific zone practice scoring. The reviewer queue is database-only; the current classroom interface does not include a reviewer panel. Pack approval records a review decision and does not certify official rules or publish a pack automatically.

## Before using real student data

- Review applicable school, parent/guardian, and jurisdiction privacy requirements; establish retention, deletion, export, backup, and incident-response procedures.
- Before wider student access, enable Supabase Auth CAPTCHA/Turnstile protection and define a retention policy for anonymous accounts and their linked roster records.
- Verify row-level security using separate teacher accounts and confirm neither account can read or alter the other's records.
- Decide how student accounts and consent will work before collecting identifiable information. This pilot only saves pseudonymous roster labels.
- Student-submitted attempts and reflections are visible to the student and the teacher who owns the class. Review the submission policies in the migrations and confirm the data and retention period suit your pilot before enabling student access.
- Test accessibility, school network restrictions, email deliverability, backup restoration, and deployment rollback with a small teacher pilot.
