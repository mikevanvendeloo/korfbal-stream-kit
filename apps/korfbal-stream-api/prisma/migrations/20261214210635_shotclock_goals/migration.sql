-- CreateTable
CREATE TABLE "ShotClockGoal" (
    "id" SERIAL NOT NULL,
    "organizationId" INTEGER NOT NULL DEFAULT missing_organization_id(),
    "productionId" INTEGER NOT NULL,
    "team" TEXT NOT NULL,
    "homeScore" INTEGER NOT NULL,
    "awayScore" INTEGER NOT NULL,
    "matchClockSeconds" INTEGER,
    "matchPart" INTEGER,
    "shotClockSeconds" INTEGER,
    "scoredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShotClockGoal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ShotClockGoal_organizationId_productionId_idx" ON "ShotClockGoal"("organizationId", "productionId");

-- AddForeignKey
ALTER TABLE "ShotClockGoal" ADD CONSTRAINT "ShotClockGoal_productionId_fkey" FOREIGN KEY ("productionId") REFERENCES "Production"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShotClockGoal" ADD CONSTRAINT "ShotClockGoal_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A row may only point at rows of its own organization (enforce_same_organization, see 20261015200000_organizations).
CREATE TRIGGER same_organization BEFORE INSERT OR UPDATE ON "ShotClockGoal" FOR EACH ROW
  EXECUTE FUNCTION enforce_same_organization('Production', 'productionId');
