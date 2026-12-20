-- AlterTable
ALTER TABLE "clinical_notes" ADD COLUMN     "ai_trace_id" TEXT;

-- CreateTable
CREATE TABLE "ai_traces" (
    "id" TEXT NOT NULL,
    "feature" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "patient_id" TEXT,
    "visit_id" TEXT,
    "lab_result_id" TEXT,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "temperature" DECIMAL(3,2) NOT NULL,
    "status" TEXT NOT NULL,
    "tool_calls" INTEGER NOT NULL,
    "repairs" INTEGER NOT NULL,
    "steps" JSONB NOT NULL,
    "output" JSONB,
    "error" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL,
    "duration_ms" INTEGER NOT NULL,

    CONSTRAINT "ai_traces_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_traces_user_id_started_at_idx" ON "ai_traces"("user_id", "started_at");

-- CreateIndex
CREATE INDEX "ai_traces_visit_id_idx" ON "ai_traces"("visit_id");

-- AddForeignKey
ALTER TABLE "clinical_notes" ADD CONSTRAINT "clinical_notes_ai_trace_id_fkey" FOREIGN KEY ("ai_trace_id") REFERENCES "ai_traces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_traces" ADD CONSTRAINT "ai_traces_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AI traces are append-only, like audit_events: every run is kept for review.
CREATE OR REPLACE FUNCTION ai_traces_block_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ai_traces rows are append-only (% blocked)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER ai_traces_no_update_delete
  BEFORE UPDATE OR DELETE ON "ai_traces"
  FOR EACH ROW EXECUTE FUNCTION ai_traces_block_change();
