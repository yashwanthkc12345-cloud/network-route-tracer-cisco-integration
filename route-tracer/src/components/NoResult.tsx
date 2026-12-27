import { Link } from 'react-router-dom';
import { useApp } from '../state/AppContext';
import { EmptyState } from './ui';

export default function NoResult() {
  const { loadSample, mode } = useApp();
  return (
    <EmptyState title="No trace results yet" text={mode === 'live' ? 'Run a trace to see real results here.' : 'Run a trace, or load a clearly labelled sample to explore the interface.'}>
      <Link className="btn btn-primary" to="/tracer">Open Route Tracer</Link>
      {mode === 'demo' && <button className="btn" onClick={loadSample}>Load illustrative sample</button>}
    </EmptyState>
  );
}
