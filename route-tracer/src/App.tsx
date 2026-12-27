import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import About from './pages/About';
import Cisco from './pages/Cisco';
import Dashboard from './pages/Dashboard';
import Hops from './pages/Hops';
import History from './pages/History';
import Latency from './pages/Latency';
import NotFound from './pages/NotFound';
import Topology from './pages/Topology';
import Tracer from './pages/Tracer';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="tracer" element={<Tracer />} />
        <Route path="topology" element={<Topology />} />
        <Route path="hops" element={<Hops />} />
        <Route path="latency" element={<Latency />} />
        <Route path="history" element={<History />} />
        <Route path="cisco" element={<Cisco />} />
        <Route path="about" element={<About />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
