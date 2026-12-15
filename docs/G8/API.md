# G8 Mobile API map
Base `/api/v1/`. No new server endpoints. All data JSON; 2xx only, 15 s client timeout. Authenticated reads use `Authorization: Bearer ...`; scoped personal reads also use `X-Workspace-Id`. Login/rotation response `{accessToken,refreshToken,expiresIn}`. Never log secrets or copy real tokens to issue reports.

| Screen | HTTP | Body/query |
|---|---|---|
| Register | POST auth/register | email, password |
| Verify | POST auth/verify | token, password |
| Login | POST auth/login | email, password, deviceLabel |
| Forgot | POST auth/forgot | email |
| Reset | POST auth/reset | token, password |
| Refresh | POST auth/refresh | refreshToken |
| Logout | POST auth/logout | current refreshToken, bearer |
| Account | GET users/me | bearer |
| Workspace list | GET workspaces | limit=100, optional cursor |
| Organization create | POST workspaces | name |
| Tutor class list | GET classes | limit=25, optional cursor |
| Tutor student list | GET students | limit=25, optional cursor |
| Calendar | GET calendar/events | from, until (exclusive, 7 days), Vietnam date |
| Forecast | GET finance/dashboard | period YYYY-MM; projectedVnd, elapsedVnd, earnedVnd, estimatedDueVnd, complete |

Errors map to Vietnamese messages by HTTP status; no raw server body displayed. GET can retry once after successful refresh; no blind replay of non-idempotent POST. A timeout on create organization has unknown server result: reload workspaces before retry. G8 does not persist personal business data to disk.
