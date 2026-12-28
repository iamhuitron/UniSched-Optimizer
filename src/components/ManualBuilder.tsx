'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChosenSection, DayIndex, Subject } from '@/lib/types';
import { findConflicts } from '@/lib/conflicts';
import { toMinutes } from '@/lib/time';
import { clearManualState, getBrowserStorage, loadManualState, saveManualState } from '@/lib/storage';
import ScheduleGrid from './ScheduleGrid';
import styles from './ManualBuilder.module.css';

const DAY_LABELS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

function summarizeBlocks(section: { blocks: { day: number; start: string; end: string }[] }): string {
  return section.blocks.map((b) => `${DAY_LABELS[b.day]} ${b.start}`).join(' · ');
}

export default function ManualBuilder({
  subjects,
  datasetKey,
  calendarName = 'horario-optimo',
}: {
  subjects: Subject[];
  datasetKey: string;
  calendarName?: string;
}) {
  const [customSubjects, setCustomSubjects] = useState<Subject[]>([]);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const hydratedRef = useRef(false);

  // Form state for adding a custom course
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSubjName, setNewSubjName] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [newProfName, setNewProfName] = useState('');
  const [newRoom, setNewRoom] = useState('');
  const [newStartTime, setNewStartTime] = useState('08:00');
  const [newEndTime, setNewEndTime] = useState('10:00');
  const [selectedDays, setSelectedDays] = useState<DayIndex[]>([0, 2]);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    hydratedRef.current = false;
    const saved = loadManualState(getBrowserStorage(), datasetKey);
    setCustomSubjects(saved.customSubjects);
    setPicks(saved.picks);
    hydratedRef.current = true;
  }, [datasetKey]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    saveManualState(getBrowserStorage(), datasetKey, { picks, customSubjects });
  }, [datasetKey, picks, customSubjects]);

  const allSubjects = useMemo(() => [...subjects, ...customSubjects], [subjects, customSubjects]);
  const customCodes = useMemo(() => new Set(customSubjects.map((s) => s.code)), [customSubjects]);

  function pickSection(subjectCode: string, sectionId: string) {
    setPicks((prev) => ({
      ...prev,
      [subjectCode]: prev[subjectCode] === sectionId ? '' : sectionId,
    }));
  }

  function removeCustomSubject(code: string) {
    setCustomSubjects((prev) => prev.filter((s) => s.code !== code));
    setPicks((prev) => {
      const next = { ...prev };
      delete next[code];
      return next;
    });
  }

  function handleClearPicks() {
    setPicks({});
    if (customSubjects.length === 0) {
      clearManualState(getBrowserStorage(), datasetKey);
    }
  }

  function toggleDay(day: DayIndex) {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  }

  function handleAddSubject(e: React.FormEvent) {
    e.preventDefault();
    const name = newSubjName.trim();
    const group = newGroupName.trim() || '101';
    if (!name) {
      setFormError('Escribe el nombre de la materia.');
      return;
    }
    if (selectedDays.length === 0) {
      setFormError('Selecciona al menos un día.');
      return;
    }
    if (toMinutes(newEndTime) <= toMinutes(newStartTime)) {
      setFormError('La hora de término debe ser posterior a la hora de inicio.');
      return;
    }

    const code = `CUSTOM-${Date.now()}`;
    const room = newRoom.trim() || undefined;
    const newSubject: Subject = {
      code,
      name,
      sections: [
        {
          id: group,
          professor: newProfName.trim() || undefined,
          blocks: selectedDays.map((day) => ({
            day,
            start: newStartTime,
            end: newEndTime,
            room,
          })),
        },
      ],
    };

    setCustomSubjects((prev) => [...prev, newSubject]);
    setPicks((prev) => ({ ...prev, [code]: group }));
    setNewSubjName('');
    setNewGroupName('');
    setNewProfName('');
    setNewRoom('');
    setFormError(null);
    setShowAddForm(false);
  }

  const chosen: ChosenSection[] = useMemo(() => {
    const result: ChosenSection[] = [];
    for (const subject of allSubjects) {
      const sectionId = picks[subject.code];
      if (!sectionId) continue;
      const section = subject.sections.find((s) => s.id === sectionId);
      if (section) result.push({ subjectCode: subject.code, subjectName: subject.name, section });
    }
    return result;
  }, [allSubjects, picks]);

  const conflicts = useMemo(() => findConflicts(chosen), [chosen]);
  const pickedCount = chosen.length;

  return (
    <div className={styles.wrap}>
      <div className={`${styles.topBar} no-print`}>
        <div className={styles.progress}>
          {pickedCount} de {allSubjects.length} materias elegidas
        </div>
        {pickedCount > 0 && (
          <button type="button" className={styles.clearBtn} onClick={handleClearPicks}>
            Limpiar selección
          </button>
        )}
      </div>

      <div className={`${styles.pickers} no-print`}>
        {allSubjects.map((subject) => (
          <div key={subject.code} className={styles.subjectRow}>
            <div className={styles.subjectHeader}>
              <span className={styles.subjectName}>
                {subject.name}
                {picks[subject.code] && <span className={styles.pickedDot} aria-hidden="true" />}
              </span>
              {customCodes.has(subject.code) && (
                <button
                  type="button"
                  className={styles.removeBtn}
                  onClick={() => removeCustomSubject(subject.code)}
                  aria-label={`Eliminar ${subject.name}`}
                >
                  Eliminar
                </button>
              )}
            </div>
            <div className={styles.chips}>
              {subject.sections.map((section) => {
                const isSelected = picks[subject.code] === section.id;
                return (
                  <button
                    key={section.id}
                    type="button"
                    className={styles.chip}
                    data-active={isSelected}
                    aria-pressed={isSelected}
                    onClick={() => pickSection(subject.code, section.id)}
                  >
                    <span className={styles.chipGroup}>{section.id}</span>
                    <span className={styles.chipTimes}>{summarizeBlocks(section)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {!showAddForm ? (
          <button type="button" className={styles.addSubjectBtn} onClick={() => setShowAddForm(true)}>
            + Agregar materia o grupo a mano
          </button>
        ) : (
          <form className={styles.customForm} onSubmit={handleAddSubject}>
            <h4 className={styles.customFormTitle}>Agregar materia manualmente</h4>
            <div className={styles.customFormRow}>
              <label className={styles.fieldLabel}>
                <span>Materia</span>
                <input
                  type="text"
                  placeholder="ej. Cálculo I"
                  className={styles.customInput}
                  value={newSubjName}
                  onChange={(e) => setNewSubjName(e.target.value)}
                  required
                />
              </label>
              <label className={styles.fieldLabel}>
                <span>Grupo</span>
                <input
                  type="text"
                  placeholder="ej. 1301"
                  className={styles.customInput}
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                />
              </label>
              <label className={styles.fieldLabel}>
                <span>Profesor (opcional)</span>
                <input
                  type="text"
                  placeholder="ej. M. López"
                  className={styles.customInput}
                  value={newProfName}
                  onChange={(e) => setNewProfName(e.target.value)}
                />
              </label>
              <label className={styles.fieldLabel}>
                <span>Salón (opcional)</span>
                <input
                  type="text"
                  placeholder="ej. A-101"
                  className={styles.customInput}
                  value={newRoom}
                  onChange={(e) => setNewRoom(e.target.value)}
                />
              </label>
            </div>

            <div className={styles.customFormRow}>
              <div className={styles.daysSelect} role="group" aria-label="Días de clase">
                <span className={styles.inlineLabel}>Días:</span>
                {([0, 1, 2, 3, 4, 5] as DayIndex[]).map((day) => {
                  const active = selectedDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      className={styles.dayBtn}
                      data-active={active}
                      aria-pressed={active}
                      onClick={() => toggleDay(day)}
                    >
                      {DAY_LABELS[day]}
                    </button>
                  );
                })}
              </div>

              <div className={styles.daysSelect}>
                <label className={styles.inlineField}>
                  <span>Inicio</span>
                  <input
                    type="time"
                    className={styles.timeInput}
                    value={newStartTime}
                    onChange={(e) => setNewStartTime(e.target.value)}
                  />
                </label>
                <label className={styles.inlineField}>
                  <span>Fin</span>
                  <input
                    type="time"
                    className={styles.timeInput}
                    value={newEndTime}
                    onChange={(e) => setNewEndTime(e.target.value)}
                  />
                </label>
              </div>
            </div>

            {formError && (
              <p className={styles.formError} role="alert">
                {formError}
              </p>
            )}

            <div className={styles.customActions}>
              <button type="submit" className={styles.saveBtn}>
                Guardar materia
              </button>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={() => {
                  setShowAddForm(false);
                  setFormError(null);
                }}
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>

      {pickedCount === 0 ? (
        <p className={styles.hint}>Elige un grupo por materia arriba para armar tu horario a mano.</p>
      ) : (
        <>
          {conflicts.length > 0 && (
            <div className={styles.conflictBox} role="alert">
              <strong>
                {conflicts.length === 1 ? 'Hay un choque:' : `Hay ${conflicts.length} choques:`}
              </strong>
              <ul>
                {conflicts.map((c, i) => (
                  <li key={i}>
                    {c.subjectNameA} (grupo {c.sectionIdA}) se empalma con {c.subjectNameB} (grupo {c.sectionIdB}) el{' '}
                    {DAY_LABELS[c.day]}: {c.startA}–{c.endA} vs {c.startB}–{c.endB}.
                  </li>
                ))}
              </ul>
            </div>
          )}
          {conflicts.length === 0 && allSubjects.length > 0 && pickedCount === allSubjects.length && (
            <div className={styles.okBox} role="status" aria-live="polite">
              Sin choques — este horario ya está completo y funciona. Tu progreso se guarda automáticamente en este
              navegador.
            </div>
          )}
          <ScheduleGrid sections={chosen} calendarName={calendarName} />
        </>
      )}
    </div>
  );
}
