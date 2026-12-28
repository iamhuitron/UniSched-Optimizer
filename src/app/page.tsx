'use client';

import { useEffect, useRef, useState } from 'react';
import type { Preferences, ScheduleDataset, ScheduleOption } from '@/lib/types';
import { solve } from '@/lib/solver';
import {
  clearSession,
  datasetStorageKey,
  getBrowserStorage,
  loadSession,
  saveSession,
} from '@/lib/storage';
import UploadPanel from '@/components/UploadPanel';
import PreferencesForm from '@/components/PreferencesForm';
import ResultsList from '@/components/ResultsList';
import ManualBuilder from '@/components/ManualBuilder';
import CatalogBrowser from '@/components/CatalogBrowser';
import styles from './page.module.css';

type Mode = 'auto' | 'manual';

export default function Home() {
  const [dataset, setDataset] = useState<ScheduleDataset | null>(null);
  const [mode, setMode] = useState<Mode>('auto');
  const [options, setOptions] = useState<ScheduleOption[] | null>(null);
  const hydratedRef = useRef(false);

  useEffect(() => {
    const saved = loadSession(getBrowserStorage());
    if (saved) {
      setDataset(saved.dataset);
      setMode(saved.dataset.subjects.length === 0 ? 'manual' : saved.mode);
    }
    hydratedRef.current = true;
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    if (!dataset) {
      clearSession(getBrowserStorage());
      return;
    }
    saveSession(getBrowserStorage(), { dataset, mode });
  }, [dataset, mode]);

  function handleDatasetLoaded(newDataset: ScheduleDataset) {
    setDataset(newDataset);
    setOptions(null);
    setMode(newDataset.subjects.length === 0 ? 'manual' : 'auto');
  }

  function handlePrefs(prefs: Preferences) {
    if (!dataset) return;
    setOptions(solve(dataset.subjects, prefs));
  }

  function reset() {
    clearSession(getBrowserStorage());
    setDataset(null);
    setOptions(null);
    setMode('auto');
  }

  const calendarName = dataset
    ? [dataset.institution, dataset.program, dataset.term].filter(Boolean).join(' ')
    : 'horario-optimo';

  return (
    <main className={styles.main}>
      <header className={`${styles.header} no-print`}>
        <span className={styles.eyebrow}>Planeador de horarios universitarios</span>
        <h1 className={styles.h1}>horario-óptimo</h1>
        {!dataset && (
          <p className={styles.subhead}>
            Sube el horario oficial de tu universidad, dile tus restricciones, y obtén las mejores combinaciones de
            grupos sin choques. O arma el tuyo a mano y te avisamos si algo se empalma.
          </p>
        )}
      </header>

      {!dataset && (
        <div className={styles.card}>
          <UploadPanel onExtracted={handleDatasetLoaded} />
          <CatalogBrowser onSelect={handleDatasetLoaded} />
        </div>
      )}

      {dataset && (
        <div className={styles.working}>
          <div className={`${styles.datasetBar} no-print`}>
            <div className={styles.datasetInfo}>
              <span className={styles.datasetName}>{dataset.institution}</span>
              <span className={styles.datasetMeta}>
                {[dataset.program, dataset.term].filter(Boolean).join(' · ')}
                {dataset.program || dataset.term ? ' · ' : ''}
                {dataset.subjects.length} materias detectadas
              </span>
            </div>
            <button type="button" className={styles.changeFile} onClick={reset}>
              Cambiar archivo
            </button>
          </div>

          <div className={`${styles.modeTabs} no-print`} role="tablist" aria-label="Modo de planeación">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'auto'}
              className={styles.modeTab}
              data-active={mode === 'auto'}
              onClick={() => setMode('auto')}
            >
              Automático
              <span>que lo arme la computadora</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'manual'}
              className={styles.modeTab}
              data-active={mode === 'manual'}
              onClick={() => {
                setMode('manual');
                setOptions(null);
              }}
            >
              Manual
              <span>lo armo yo, grupo por grupo</span>
            </button>
          </div>

          <div className={styles.card}>
            {mode === 'auto' && !options && <PreferencesForm subjects={dataset.subjects} onSubmit={handlePrefs} />}

            {mode === 'auto' && options && (
              <>
                <button type="button" className={`${styles.backLink} no-print`} onClick={() => setOptions(null)}>
                  ← Ajustar restricciones
                </button>
                <ResultsList options={options} calendarName={calendarName} />
              </>
            )}

            {mode === 'manual' && (
              <ManualBuilder
                subjects={dataset.subjects}
                datasetKey={datasetStorageKey(dataset)}
                calendarName={calendarName}
              />
            )}
          </div>
        </div>
      )}
    </main>
  );
}
