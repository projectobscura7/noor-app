-- AlterTable
ALTER TABLE "PushSubscription" ADD COLUMN     "planReminderEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "planReminderHour" INTEGER NOT NULL DEFAULT 20;
