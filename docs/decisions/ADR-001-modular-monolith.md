# ADR-001 · Modular monolith

**Status** Accepted for the design.

The assessment needs a full-stack system with auditable inventory changes. Keep one Express application with Auth, Events, Bookings and Inventory modules on a shared PostgreSQL database. Use a separate React build and a workspace package for shared API contracts.

Define each module’s boundary by behaviour and keep transactions in the service coordinating the use case. Local development requires one database and one API process. Keep module dependencies explicit so new behaviours can extend the design without coupling presentation or HTTP to persistence.
