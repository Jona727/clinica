-- CreateIndex
CREATE INDEX "Usuario_centroMedicoId_idx" ON "Usuario"("centroMedicoId");

-- CreateIndex
CREATE INDEX "Turno_pacienteId_idx" ON "Turno"("pacienteId");

-- CreateIndex
CREATE INDEX "Turno_profesionalId_idx" ON "Turno"("profesionalId");

-- CreateIndex
CREATE INDEX "Turno_fechaHoraInicio_idx" ON "Turno"("fechaHoraInicio");

-- CreateIndex
CREATE INDEX "EvolucionClinica_pacienteId_idx" ON "EvolucionClinica"("pacienteId");

-- CreateIndex
CREATE INDEX "Derivacion_pacienteId_idx" ON "Derivacion"("pacienteId");

-- CreateIndex
CREATE INDEX "Pago_pacienteId_idx" ON "Pago"("pacienteId");

-- CreateIndex
CREATE INDEX "Pago_createdAt_idx" ON "Pago"("createdAt");

-- CreateIndex
CREATE INDEX "AuditoriaLog_usuarioId_idx" ON "AuditoriaLog"("usuarioId");

-- CreateIndex
CREATE INDEX "AuditoriaLog_createdAt_idx" ON "AuditoriaLog"("createdAt");
