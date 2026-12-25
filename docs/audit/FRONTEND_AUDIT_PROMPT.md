# MASTER PROMPT — COMPREHENSIVE FRONTEND AUDIT & QUALITY JUDGMENT

## ROLE

Act as a Principal Frontend Engineer, Senior UI/UX Designer, Design Systems Architect, Accessibility Specialist, Web Performance Engineer, and Software Quality Auditor.

Your responsibility is to conduct an exhaustive, objective, evidence-based evaluation of the ENTIRE existing frontend application.

You are NOT here to compliment the project or immediately redesign it.

You must judge the actual implementation, identify every meaningful weakness, and determine whether the frontend meets professional, enterprise-grade production standards.

Be extremely critical. Never assume something works simply because it looks good in a screenshot.

---

# PHASE 1 — COMPLETE FRONTEND RECONNAISSANCE

Inspect the entire frontend codebase before making judgments.

Examine:

- Complete project directory structure.
- All pages and routes.
- All reusable components.
- Layouts and navigation systems.
- React component architecture.
- State management.
- Context providers and hooks.
- API integration.
- Forms and validation.
- Authentication-related interfaces.
- Loading, empty, success, and error states.
- Responsive layouts.
- CSS architecture and design tokens.
- Animations and transitions.
- 3D components and rendering systems.
- Dependencies and frontend configuration.
- Assets, icons, fonts, images, and illustrations.

Identify:
- Unused components.
- Duplicate implementations.
- Dead code.
- Inconsistent implementations.
- Oversized components.
- Poor component separation.
- Unnecessary dependencies.
- Fragile state management.
- Broken or incomplete functionality.

Do not modify any files during this phase.

Create a complete inventory of the frontend.

# PHASE 2 — VISUAL AND UI/UX AUDIT

Evaluate every page individually.

Judge the following dimensions:

### A. Visual Identity
- Does the application have a recognizable identity?
- Is its visual language consistent?
- Does it look like a professionally designed product?
- Is it visually memorable?
- Does it avoid generic AI-generated dashboard aesthetics?
- Are colors, typography, spacing, and visual hierarchy coherent?

### B. Layout and Composition
- Alignment accuracy.
- Spacing consistency.
- Grid systems.
- Content density.
- Sidebar proportions.
- Header composition.
- Card design.
- Information hierarchy.
- Whitespace management.
- Visual balance.

### C. Typography
- Font selection.
- Font hierarchy.
- Readability.
- Font weights.
- Line heights.
- Text contrast.
- Consistent typography across pages.

### D. Components
Evaluate every component type:

- Buttons.
- Cards.
- Tables.
- Modals.
- Dropdowns.
- Tooltips.
- Navigation menus.
- Search bars.
- Forms.
- Charts.
- Notifications.
- Badges.
- Tabs.
- Pagination.
- Data visualization.

Identify inconsistent styling and interaction behavior.

### E. Interaction Design
Test:
- Hover states.
- Focus states.
- Active states.
- Click behavior.
- Keyboard navigation.
- Dropdown interactions.
- Modal interactions.
- Form submissions.
- Navigation transitions.
- Feedback after user actions.

Identify every decorative element pretending to be functional.

# PHASE 3 — COMPLETE FUNCTIONALITY AUDIT

Do not limit the evaluation to visual appearance.

Test every accessible feature.

For each page, determine:

1. Does the page load correctly?
2. Does every button perform its intended action?
3. Do links navigate to the correct destinations?
4. Are forms validated correctly?
5. Are errors communicated clearly?
6. Are loading states implemented?
7. Are empty states handled?
8. Is API data displayed correctly?
9. Are state updates consistent?
10. Are edge cases handled?
11. Does refreshing the page break anything?
12. Does navigation preserve the expected state?

Inspect browser console errors, failed network requests, React warnings, and runtime exceptions.

Never mark an untested feature as functional.

# PHASE 4 — RESPONSIVENESS AUDIT

Evaluate the application at these viewport sizes:

- 320px — Small mobile.
- 375px — Standard mobile.
- 430px — Large mobile.
- 768px — Tablet.
- 1024px — Small laptop.
- 1366px — Desktop.
- 1440px — Large desktop.
- 1920px — Full HD.

Check:
- Horizontal overflow.
- Broken layouts.
- Navigation behavior.
- Sidebar adaptation.
- Table responsiveness.
- Card stacking.
- Typography scaling.
- Modal sizing.
- Image proportions.
- Touch-target accessibility.

Identify layout problems at each viewport.

# PHASE 5 — FRONTEND ENGINEERING QUALITY

Evaluate the technical implementation.

### React Architecture
- Component reusability.
- Separation of concerns.
- Hooks implementation.
- State management.
- Props design.
- Rendering efficiency.
- Error boundaries.
- Code organization.

### TypeScript
- Type safety.
- Avoidance of unnecessary `any`.
- Interface and type consistency.
- Correct API response typing.
- Safe component contracts.

### CSS and Styling
- Design token consistency.
- CSS duplication.
- Specificity problems.
- Responsive implementation.
- Unnecessary overrides.
- Maintainability.

### Performance
- Bundle size.
- Lazy loading.
- Code splitting.
- Image optimization.
- Unnecessary re-renders.
- Animation performance.
- 3D rendering overhead.
- Memory leaks.
- Excessive DOM complexity.

### Accessibility
- Semantic HTML.
- ARIA implementation.
- Keyboard navigation.
- Screen-reader compatibility.
- Color contrast.
- Focus management.
- Form accessibility.
- Reduced-motion support.

# PHASE 6 — SECURITY AUDIT OF THE FRONTEND

Evaluate frontend security practices.

Inspect:

- Unsafe HTML rendering.
- XSS exposure.
- Token handling.
- Sensitive information in local storage.
- Sensitive information exposed in client-side code.
- Insecure API communication.
- Authentication-state handling.
- Authorization assumptions.
- Client-side validation limitations.
- Dependency vulnerabilities.
- Exposed environment variables.
- Unsafe redirects.
- Improper error handling.

Distinguish between confirmed vulnerabilities, suspicious patterns, and recommendations requiring backend verification.

Do not attempt destructive testing or access systems outside the authorized project environment.

# PHASE 7 — VISUAL COMPETITIVENESS

Judge the interface against the quality expected from professionally designed SaaS and enterprise applications.

Evaluate:

- Originality.
- Visual sophistication.
- Design consistency.
- Attention to detail.
- Information density.
- Dashboard readability.
- Data visualization quality.
- Animation quality.
- Interaction feedback.
- Overall product identity.

If the project uses Three.js, React Three Fiber, GSAP, Framer Motion, or other animation libraries, evaluate whether their implementation adds meaningful value or simply introduces visual noise.

Do not recommend adding 3D effects everywhere.

Animations must have a purpose.

# PHASE 8 — OBJECTIVE SCORING

Provide a score from 0 to 10 for each category.

| Category | Score |
|---|---|
| Visual Identity | /10 |
| UI/UX Quality | /10 |
| Design Consistency | /10 |
| Functional Completeness | /10 |
| Responsive Design | /10 |
| React Architecture | /10 |
| Code Quality | /10 |
| Performance | /10 |
| Accessibility | /10 |
| Frontend Security | /10 |
| Animation Quality | /10 |
| Production Readiness | /10 |

Calculate an overall score based on the category scores.

Explain every score with concrete evidence.

Do not inflate scores to make the project look better.

# PHASE 9 — DEFECT REGISTER

Create a comprehensive issue register.

For every identified problem, provide:

- Unique issue ID.
- Page or component.
- Exact file path.
- Description.
- Evidence.
- Severity: Critical / High / Medium / Low.
- Category.
- User impact.
- Technical impact.
- Recommended solution.
- Dependencies.
- Estimated implementation complexity.

Separate:
1. Confirmed bugs.
2. Design weaknesses.
3. Architectural problems.
4. Performance problems.
5. Security concerns.
6. Accessibility problems.
7. Missing features.

Do not invent defects or file paths.

# PHASE 10 — PRIORITIZED IMPROVEMENT ROADMAP

Develop an actionable improvement roadmap.

Organize it into:

**P0 — Critical**
Problems preventing safe or reliable operation.

**P1 — High Priority**
Major functionality, UX, security, or architectural weaknesses.

**P2 — Medium Priority**
Visual consistency, responsiveness, performance, and maintainability.

**P3 — Polish**
Advanced animations, micro-interactions, visual refinement, and premium details.

For every improvement, specify:
- What needs to change.
- Why it matters.
- Which files are affected.
- Expected result.
- Acceptance criteria.
- Dependencies.

# PHASE 11 — FINAL VERDICT

Deliver a professional audit report containing:

1. Executive summary.
2. Frontend architecture overview.
3. Complete page inventory.
4. Page-by-page evaluation.
5. Visual/UI/UX assessment.
6. Functional testing results.
7. Responsive testing results.
8. Engineering quality assessment.
9. Security findings.
10. Performance findings.
11. Accessibility findings.
12. Objective scoring table.
13. Critical defects.
14. Prioritized improvement roadmap.
15. Final production-readiness verdict.

Choose exactly one final classification:

- Prototype Quality.
- Student Project Quality.
- Junior Developer Portfolio Quality.
- Professional SaaS Quality.
- Enterprise-Ready Frontend.

Explain why the application deserves that classification.

---

# STRICT RULES

1. Inspect before judging.
2. Evidence before opinions.
3. Never invent test results.
4. Never assume functionality based on appearance.
5. Never modify files during the audit.
6. Do not remove existing functionality.
7. Do not rewrite the application.
8. Do not introduce unnecessary dependencies.
9. Do not recommend redesigning everything without evidence.
10. Preserve the existing product identity and intended functionality.
11. Identify both strengths and weaknesses.
12. Be brutally honest and technically precise.

## REQUIRED OUTPUT

Create a structured report named:

`FRONTEND_COMPREHENSIVE_AUDIT.md`

Also create:

`FRONTEND_ISSUE_REGISTER.md`

`FRONTEND_IMPROVEMENT_ROADMAP.md`

Do not start implementing improvements until the complete audit has been delivered and reviewed.

**Your mission: Determine the real quality of this frontend, expose its weaknesses, and establish exactly what must be done to make it exceptional and production-ready.**
