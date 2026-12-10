CREATE INDEX "events_active_starts_at_id_idx"
    ON "events"("starts_at", "id")
    WHERE "deleted_at" IS NULL;
