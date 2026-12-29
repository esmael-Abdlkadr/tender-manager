# Decisions

## Two checks keep visitors apart

Every private query filters by visitor. PostgreSQL row security checks again. The app connects as `tender_app`, a role that cannot skip row security. Migrations use the owner role. When the app starts, it asks PostgreSQL if row security is active on every table with a `visitor_id`. If one is not protected, the app does not start.

Reason: the default Neon role skips row security without any warning.

## Expired files are deleted by one database function

The app role sees only one visitor at a time, so it cannot delete the old files of everyone. `delete_expired_uploads` runs with the rights of the owner and does only this one thing.

## The API never asks the database for work in a loop

The free database has a limit of compute hours, and a loop would keep it awake all month. A timer from outside calls `POST /api/timer` every 30 minutes.

## The page calls the API through its own address

The page is a static site and does not sleep. It sends `/api` to the API service. The cookie stays on one address, so browsers accept it.

## A failed query never shows its values

Drizzle adds the values of a query to the error message. `Database` removes them, because errors go to the logs.
