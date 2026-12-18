-- CreateTable
CREATE TABLE "chat_sessions" (
    "project_id" BIGINT NOT NULL,
    "user_id" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "chat_sessions_pkey" PRIMARY KEY ("project_id","user_id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "id" BIGSERIAL NOT NULL,
    "project_id" BIGINT NOT NULL,
    "user_id" BIGINT NOT NULL,
    "role" VARCHAR(255) NOT NULL,
    "content" TEXT,
    "tokens_used" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_events" (
    "id" BIGSERIAL NOT NULL,
    "chat_message_id" BIGINT NOT NULL,
    "type" VARCHAR(255) NOT NULL,
    "sequence_order" INTEGER NOT NULL,
    "content" TEXT,
    "file_path" VARCHAR(255),
    "metadata" TEXT,
    "saga_id" VARCHAR(255),
    "status" VARCHAR(255),

    CONSTRAINT "chat_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usage_logs" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "date" DATE NOT NULL,
    "tokens_used" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "usage_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_chat_messages_session_created" ON "chat_messages"("project_id", "user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "chat_events_saga_id_key" ON "chat_events"("saga_id");

-- CreateIndex
CREATE INDEX "idx_chat_events_message_seq" ON "chat_events"("chat_message_id", "sequence_order");

-- CreateIndex
CREATE UNIQUE INDEX "usage_logs_user_id_date_key" ON "usage_logs"("user_id", "date");

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_project_id_user_id_fkey" FOREIGN KEY ("project_id", "user_id") REFERENCES "chat_sessions"("project_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_events" ADD CONSTRAINT "chat_events_chat_message_id_fkey" FOREIGN KEY ("chat_message_id") REFERENCES "chat_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
