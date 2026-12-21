# Student Life Helper — Exam demonstration

## Before the exam
Install Python 3.12 and dependencies on the target Mac or Windows PC. Test Microsoft sign-in and extension separately on the real university account; confirm the same account is open in both tabs. Back up the live database. Prepare the offline demo using DEMO_START.sh or DEMO_WINDOWS.bat, then stop it before starting the live server. The sample mode uses separate student-demo.db, local login, and labelled fictional data.

## Live walkthrough (English)
1. Student: sign in via Microsoft, show Dashboard and Teams import. Explain university consent honestly if Graph is denied; show actual diagnostic, not a simulated error. Use extension as an alternative.
2. Show task list, course filters, deadline/status override and reset to Teams data. Expand a task, show reference link and local study notes. Search for a course, assignment, and material with the same search field.
3. Show Grades by course, timetable, Pomodoro and Night Study Time, dark/light themes. Show the manually planned duration and actual Pomodoro study time. Explain that linked files are not downloaded by default.
4. Switch EN/RU/ҚАЗ.
5. Parent: student grants access by username, parent signs in, sees read-only subject progress, task filters and grades. Revoke access as student, refresh parent.
6. Admin: sign in, show stats and role filter. Create a local parent test account. Edit, block, show denied login, unblock, delete, and view the audit log. Do not delete the real linked student account.

In the offline version, click the local sign-in button for each sample role: student / parent / admin, password Study2026!. Use sample data only. Real sync is intentionally disabled in this mode.

## Presentation content (15 points)
1. Topic: Student Life Helper — Design and Development of an Academic Management System with Microsoft Teams Integration.
2. Aim: unify assignments, academic progress and study planning while preserving student control over parent sharing.
3. Objectives: simplify assignment import; support task/course/material management; estimate and track workload; provide controlled parent progress sharing; provide role-based administration and multilingual access.
4. Competitive analysis: Microsoft Teams (coursework/submissions), Todoist (personal task organization), Notion (flexible planning). SLH combines university assignments with local study planning and opt-in progress sharing. It does not replace assignment submission.
5. SWOT: strengths — local planner, three roles, multilingual UI, manual study-time planning; weaknesses — external authorization and changing Teams UI; opportunities — official consent, AI-assisted planning (future), improved import and accessibility; threats — API changes and inaccurate imported data.
6. Use-case diagram: see diagrams below.
7. ER diagram: see diagrams below. Use PK/FK labels in slides.
8. Future Improvements (optional final slide): AI-powered assignment analysis, automatic estimation of completion time, personalized learning recommendations and improved material search. These are planned, not implemented. Suggested narration: "In the future, we plan to integrate a local AI assistant that will analyze assignments, estimate study time and recommend relevant learning materials."

## Main use cases
```mermaid
flowchart LR
    S[Student] --> A[Microsoft sign-in]
    S --> B[Import assignments]
    S --> C[Manage courses and tasks]
    S --> D[Search materials]
    S --> E[Track study time]
    S --> F[Grant or revoke parent access]
    P[Parent] --> G[View shared assignments and grades]
    P --> H[View progress by course]
    X[Administrator] --> J[Manage local users]
    X --> K[Block or unblock accounts]
    X --> L[View action log]
```

## Core ER model
```mermaid
erDiagram
    USERS ||--o{ COURSES : owns
    USERS ||--o{ TASKS : owns
    COURSES |o--o{ TASKS : groups
    COURSES ||--o{ MATERIALS : includes
    USERS ||--o{ FAMILY : shares
    USERS ||--o{ FAMILY : receives
    TASKS ||--o{ PROGRESS : tracks
    USERS ||--o{ PROGRESS : records
    TASKS ||--o| TASK_TEAMS_GRADES : receives
    TASKS ||--o{ TASK_REFERENCE_LINKS : references
    USERS {
        int id PK
        string login UK
        string role
    }
    COURSES {
        int id PK
        int owner FK
        string title
    }
    TASKS {
        int id PK
        int owner FK
        int course FK
        string title
        string deadline
    }
    MATERIALS {
        int id PK
        int course FK
        string title
    }
    FAMILY {
        int student PK,FK
        int parent PK,FK
    }
    PROGRESS {
        int uid PK,FK
        int task PK,FK
    }
    TASK_TEAMS_GRADES {
        int task PK,FK
        string grade
    }
    TASK_REFERENCE_LINKS {
        int id PK
        int task FK
        string url
    }
```

The diagrams depict the implemented core; more tables store sessions, synchronization overrides, exclusion rules and administration logs. This is a presentation outline, not an exported slide deck. Verify each live operation once before examination.
