# API Contract ban dau cho Electron Client

Base URL:

```text
https://<domain>/api
```

Auth:

```http
Authorization: Bearer <access_token>
```

## Auth

```http
POST /auth/login
POST /auth/refresh
POST /auth/logout
GET  /auth/me
```

## Candidates

```http
GET    /candidates?status=&search=
POST   /candidates
GET    /candidates/:id
PATCH  /candidates/:id
DELETE /candidates/:id
POST   /candidates/:id/lock
POST   /candidates/:id/unlock
POST   /candidates/:id/comments
POST   /candidates/:id/call-logs
POST   /candidates/:id/files
```

Update candidate bat buoc gui `version`:

```json
{
  "version": 3,
  "data": {
    "status": "APPOINTED",
    "expectedArrivalDate": "2026-07-10"
  }
}
```

Neu conflict:

```json
{
  "statusCode": 409,
  "message": "Ho so da duoc nguoi khac sua. Vui long tai lai truoc khi luu."
}
```

## Projects

```http
GET  /projects
POST /projects
PATCH /projects/:id
```

## Integrations

```http
GET  /integrations
POST /integrations/facebook
POST /integrations/openai
POST /integrations/claude
POST /integrations/gemini
POST /integrations/:provider/test
```

## Sync cho client offline cache

```http
POST /sync/push
GET  /sync/pull?since=<cursor>
```

Push payload:

```json
{
  "deviceId": "windows-device-id",
  "items": [
    {
      "localId": "abc",
      "entity": "candidate",
      "operation": "update",
      "serverId": "uuid",
      "version": 2,
      "data": {}
    }
  ]
}
```

Pull response:

```json
{
  "cursor": "next-cursor",
  "items": []
}
```
