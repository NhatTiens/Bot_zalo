# G3 API implemented source contract (RC)
Base `/api/v1`; JSON bodies strict (unknown fields rejected), protected routes `Authorization: Bearer <accessToken>`. Errors `{code,message,requestId}`; `Cache-Control: no-store`. 200 unless indicated. This is a reviewed delta to G1, which remains unchanged. Runtime Swagger lists routes; request/response schemas here require full OpenAPI reconciliation before G4. No live service claim.

| Method / path | Body / query | Response |
|---|---|---|
| POST /auth/register | email,password | accepted:true; pending account, dev mail |
| POST /auth/verify | token,password (new mandatory) | accepted:true |
| POST /auth/login | email,password, optional deviceLabel | accessToken,refreshToken,expiresIn |
| POST /auth/refresh | refreshToken | accessToken,refreshToken,expiresIn |
| POST /auth/forgot | email | accepted:true |
| POST /auth/reset | token,password | accepted:true |
| POST /auth/logout | refreshToken, same family as bearer | accepted:true |
| GET /users/me | none | id,email,status |
| GET /auth/sessions | none | items (active family session id,familyId,deviceLabel,createdAt,expiresAt,current), cap 100 |
| DELETE /auth/sessions/:familyId | none | accepted:true |
| GET /workspaces | limit 1–100 default 25, cursor UUID | items (id,kind,name,role,version),nextCursor |
| POST /workspaces | name | workspace + role, 201 |
| GET /workspaces/invitations | none | items (id,role,version,workspace), cap 100 |
| GET /workspaces/:id/members | owner only | items (id,userId,role,status,version), cap 100 |
| POST /workspaces/:id/members | userId,role | membership, 201; owner only |
| POST /workspaces/:id/accept | If-Match: "version" | accepted:true |
| PATCH /workspaces/:id/members/:memberId | role OR revoke:true, If-Match: "version" | updated membership; owner only |
| POST /auth/reauth | password | reauthProof,expiresIn |
| POST /privacy/requests | kind EXPORT/DELETE,reauthProof; Idempotency-Key 16–128 chars | id,state,202 |
| GET /privacy/requests | none | items (id,kind,state,createdAt), cap 100 |

Protected requests revalidate access in DB transaction; no account or tenant input controls actor. 404 for inaccessible workspace, 403 for insufficient role within authorized org. 412 for stale version. 409 for last owner or conflict; 401 invalid/expired/revoked. New org and invite are not idempotency-key protected yet; duplicate invite rejected by membership uniqueness. Do not retry POST org after unknown network result blindly. List caps other than workspaces are known limitation. G3 additions must be merged into consolidated OpenAPI at acceptance; no invented endpoints implemented.
