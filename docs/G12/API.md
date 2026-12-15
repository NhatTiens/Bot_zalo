# G12 API (v1)

Prefix `/api/v1/intermediary`. Bearer and `X-Workspace-Id` (active ORG membership). Every mutation of existing records requires quoted `If-Match` version except duplicate-safe creation and local draft. Page size default 25, max 100, UUID `cursor`.

| Method/path | Body / output |
|---|---|
| GET /dashboard | workspace name, role, state counts, applicant count, all-time receivedFeeVnd/outstandingFeeVnd |
| GET /recruitments | items,nextCursor |
| POST /recruitments | code,title,subject,grade,mode,sessionsPerWeek,duration,payVnd,feeVnd,minExperienceYears |
| GET /recruitments/:id | recruitment and assignment history |
| GET /recruitments/:id/applicants | items with match eligibility/reasons, nextCursor |
| POST /recruitments/:id/applicants | sourceRef,alias,subject,grade,mode,experienceYears,minPayVnd,availabilityConfirmed,consentConfirmed:true |
| POST /recruitments/:id/applicants/:aid/review | status SHORTLISTED/REJECTED/WITHDRAWN,confirm:true; applicant version |
| POST /recruitments/:id/action | action OPEN/REVIEW/OFFER/DECLINE/ASSIGN/REOPEN/CANCEL/FEE_RECEIVED,confirm:true; applicantId only for OFFER; recruitment version |
| POST /recruitments/:id/reply-draft | code,intent:APPLY,confirm:true; delivered:false,externalActions:false,version |

Duplicate creation with same normalized code or sourceRef and identical terms returns original row; changed content conflicts. Do not automatically replay ambiguous writes. Reload resource first. 400 invalid input, 403 unauthorized action, 404 invisible resource, 409 conflict, 412 stale version. No external actions. 500 recruitments and 1000 assignment history rows per Workspace; 100 applicants per recruitment. Full test script uses 11 migrations and 12 HTTP suites. Existing G3 membership routes remain unchanged.
