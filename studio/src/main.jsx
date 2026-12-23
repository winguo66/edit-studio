import {createRoot} from 'react-dom/client';
import {App} from './App.jsx';
import {projectName} from './lib/api.js';
import {Home} from './ui/Home.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(projectName ? <App /> : <Home />);
