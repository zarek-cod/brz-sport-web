import { useState, useEffect } from 'react';
// IMPORTAMOS FIREBASE
import { db } from './firebase';
import { collection, addDoc, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';

const styles = `
  @keyframes blob-pulse {
    0%, 100% { transform: translate(0px, 0px) scale(1); opacity: 0.3; }
    33% { transform: translate(30px, -50px) scale(1.1); opacity: 0.5; }
    66% { transform: translate(-20px, 20px) scale(0.9); opacity: 0.3; }
  }
  .animate-blob-pulse {
    animation: blob-pulse 10s infinite alternate;
  }
`;

function App() {
  const [horaActual, setHoraActual] = useState(new Date());
  const [mostrarModal, setMostrarModal] = useState(false);
  const [error, setError] = useState('');
  const [filtro, setFiltro] = useState({ tipo: 'todos', hora: '' });
  const [modoModal, setModoModal] = useState('crear');
  const [firebaseIdEditando, setFirebaseIdEditando] = useState(null); // ID real de base de datos

  const [seguridad, setSeguridad] = useState({
    abierto: false, accion: '', jugador: null, pin: '', error: ''
  });

  const [formulario, setFormulario] = useState({
    nick: '', id: '', pin: '', estadoDia: 'disponible', horarios: [{ inicio: '', fin: '' }]
  });

  const [jugadores, setJugadores] = useState([]);
  const [cargando, setCargando] = useState(true);

  // RELOJ TIEMPO REAL
  useEffect(() => {
    const timer = setInterval(() => setHoraActual(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // NUEVO: LEER JUGADORES DE FIREBASE EN TIEMPO REAL
  useEffect(() => {
    const coleccionJugadores = collection(db, 'jugadores');
    // onSnapshot escucha los cambios en vivo de la base de datos
    const unsuscribe = onSnapshot(coleccionJugadores, (snapshot) => {
      const listaJugadores = snapshot.docs.map(documento => ({
        firebaseId: documento.id, // El ID único que Firebase le da al documento
        ...documento.data()       // Los datos de nuestro jugador (nick, id, horarios, etc)
      }));
      setJugadores(listaJugadores);
      setCargando(false);
    });

    return () => unsuscribe();
  }, []);

  useEffect(() => {
    if (!mostrarModal) {
      setError('');
      setFormulario({ nick: '', id: '', pin: '', estadoDia: 'disponible', horarios: [{ inicio: '', fin: '' }] });
      setModoModal('crear');
      setFirebaseIdEditando(null);
    }
  }, [mostrarModal]);

  const handleChange = (e) => setFormulario({ ...formulario, [e.target.name]: e.target.value });
  const handleHorarioChange = (index, campo, valor) => {
    const nuevosHorarios = [...formulario.horarios];
    nuevosHorarios[index][campo] = valor;
    setFormulario({ ...formulario, horarios: nuevosHorarios });
  };
  const agregarRango = () => setFormulario({ ...formulario, horarios: [...formulario.horarios, { inicio: '', fin: '' }] });
  const eliminarRango = (idx) => setFormulario({ ...formulario, horarios: formulario.horarios.filter((_, i) => i !== idx) });

  const iniciarEdicion = (jugador) => setSeguridad({ abierto: true, accion: 'editar', jugador, pin: '', error: '' });
  const iniciarEliminacion = (jugador) => setSeguridad({ abierto: true, accion: 'eliminar', jugador, pin: '', error: '' });

  // NUEVO: PROCESAR SEGURIDAD (ELIMINAR DE FIREBASE)
  const procesarSeguridad = async () => {
    if (seguridad.pin !== seguridad.jugador.pin) {
      setSeguridad({ ...seguridad, error: '❌ PIN INCORRECTO. Acceso denegado.' });
      return;
    }

    if (seguridad.accion === 'editar') {
      setFormulario({ ...seguridad.jugador });
      setModoModal('editar');
      setFirebaseIdEditando(seguridad.jugador.firebaseId);
      setSeguridad({ abierto: false, accion: '', jugador: null, pin: '', error: '' });
      setMostrarModal(true);
    } 
    else if (seguridad.accion === 'eliminar') {
      try {
        // Borramos el documento directamente de Firebase
        await deleteDoc(doc(db, "jugadores", seguridad.jugador.firebaseId));
        setSeguridad({ abierto: false, accion: '', jugador: null, pin: '', error: '' });
      } catch (error) {
        setSeguridad({ ...seguridad, error: 'Error al conectar con la base de datos.' });
      }
    }
  };

  const validarFormulario = () => {
    if (!formulario.nick.trim() || !formulario.id.trim() || !formulario.pin.trim()) return "Todos los campos son obligatorios.";
    if (!/^\d+$/.test(formulario.id)) return "El ID debe contener única y exclusivamente números.";
    if (!/^\d{4,}$/.test(formulario.pin)) return "El PIN debe tener al menos 4 números.";

    if (modoModal === 'crear') {
      if (jugadores.some(j => j.id === formulario.id)) return "Este ID ya está registrado en el clan.";
    }

    if (formulario.estadoDia === 'disponible') {
      for (let i = 0; i < formulario.horarios.length; i++) {
        const h1 = formulario.horarios[i];
        if (!h1.inicio || !h1.fin) return `Completa las horas del Rango ${i + 1}.`;
        if (h1.inicio >= h1.fin) return `En el Rango ${i + 1}, 'Desde' debe ser menor que 'Hasta'.`;
        for (let j = i + 1; j < formulario.horarios.length; j++) {
          const h2 = formulario.horarios[j];
          if (!h2.inicio || !h2.fin) continue; 
          if (h1.inicio < h2.fin && h1.fin > h2.inicio) return `El Rango ${i + 1} choca con el Rango ${j + 1}.`;
        }
      }
    }
    return null; 
  };

  // NUEVO: GUARDAR EN FIREBASE (CREAR O EDITAR)
  const handleSubmit = async (e) => {
    e.preventDefault();
    const mensajeError = validarFormulario();
    if (mensajeError) { setError(mensajeError); return; }

    try {
      if (modoModal === 'crear') {
        // Agrega un nuevo documento a la colección "jugadores"
        await addDoc(collection(db, "jugadores"), formulario);
      } else if (modoModal === 'editar') {
        // Actualiza el documento existente en Firebase
        const docRef = doc(db, "jugadores", firebaseIdEditando);
        
        // Creamos una copia del formulario sin el firebaseId para no guardarlo como un campo más
        const datosAActualizar = { ...formulario };
        delete datosAActualizar.firebaseId; 

        await updateDoc(docRef, datosAActualizar);
      }
      setMostrarModal(false);
    } catch (error) {
      setError("Hubo un error al guardar en la base de datos.");
      console.error(error);
    }
  };

  const obtenerEstadoVisual = (jugador, horaReferencia = new Date()) => {
    if (jugador.estadoDia === 'no_disponible') return 'rojo';
    const horaStr = horaReferencia.getHours().toString().padStart(2, '0') + ":" + horaReferencia.getMinutes().toString().padStart(2, '0');
    const estaEnHorario = jugador.horarios.some(h => horaStr >= h.inicio && horaStr <= h.fin);
    return estaEnHorario ? 'verde' : 'gris';
  };

  const jugadoresFiltrados = jugadores.filter(jugador => {
    if (filtro.tipo === 'todos') return true;
    if (jugador.estadoDia === 'no_disponible') return false;
    if (filtro.tipo === 'ahora') return obtenerEstadoVisual(jugador, horaActual) === 'verde';
    if (filtro.tipo === 'hora_especifica' && filtro.hora) {
      const fechaFiltro = new Date();
      const [horas, minutos] = filtro.hora.split(':');
      fechaFiltro.setHours(horas, minutos);
      return obtenerEstadoVisual(jugador, fechaFiltro) === 'verde';
    }
    return true;
  });

  return (
    <div className="bg-[#030005] min-h-screen text-zinc-100 font-sans pb-24 selection:bg-red-600/30 relative overflow-hidden">
      <style>{styles}</style>
      <div className="absolute inset-0 z-0 opacity-[0.03]" style={{ backgroundImage: 'linear-gradient(#f00 1px, transparent 1px), linear-gradient(90deg, #f00 1px, transparent 1px)', backgroundSize: '40px 40px' }}></div>
      <div className="absolute -top-48 -left-48 w-96 h-96 bg-red-950/30 rounded-full blur-[120px] z-0 opacity-40 animate-blob-pulse"></div>
      <div className="absolute -bottom-48 -right-48 w-96 h-96 bg-red-950/30 rounded-full blur-[120px] z-0 opacity-40 animate-blob-pulse" style={{ animationDelay: '5s' }}></div>

      <header className="bg-black/80 backdrop-blur-xl border-b-2 border-red-700/80 sticky top-0 z-10 shadow-[0_10px_40px_rgba(220,38,38,0.2)]">
        <div className="max-w-7xl mx-auto px-5 py-5 flex justify-between items-center">
          <h1 className="text-3xl md:text-4xl font-black italic tracking-tighter text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.3)]Metallic">
            BRZ <span className="text-red-600">SPORT</span>
          </h1>
          <div className="text-right flex items-center gap-6">
            <p className="text-base text-zinc-200 capitalize font-semibold tracking-wide hidden sm:block">
              {horaActual.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' })}
            </p>
            <p className="text-4xl md:text-5xl font-black font-mono text-red-500 drop-shadow-[0_0_15px_rgba(239,68,68,0.8)] leading-none">
              {horaActual.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-5 py-10 relative z-1">
        
        <div className="bg-zinc-900/70 backdrop-blur-lg rounded-2xl p-5 mb-10 border border-red-900/40 flex flex-col md:flex-row gap-5 items-center justify-between shadow-2xl">
          <h2 className="text-xl font-bold text-white tracking-wide flex items-center gap-3"><span className="text-red-500 text-2xl">⚔️</span> Roster del Clan</h2>
          <div className="flex gap-4 w-full md:w-auto items-center">
            <button onClick={() => setFiltro(f => f.tipo === 'ahora' ? {tipo: 'todos', hora: ''} : {tipo: 'ahora', hora: ''})} className={`flex-1 md:flex-none px-6 py-2.5 rounded-xl font-bold text-sm transition-all duration-300 shadow-lg ${filtro.tipo === 'ahora' ? 'bg-green-600 hover:bg-green-500 text-white shadow-green-900/60' : 'bg-red-700 hover:bg-red-600 text-white shadow-red-900/60'}`}>
              {filtro.tipo === 'ahora' ? 'Mostrar Todos' : 'Disponibles Ahora'}
            </button>
            <span className="text-zinc-700 hidden md:inline">|</span>
            <div className="flex items-center gap-3 bg-black/60 px-4 py-2 rounded-xl border border-red-900/30">
              <span className="text-xs text-zinc-300 font-medium uppercase">Filtrar hora:</span>
              <input type="time" value={filtro.hora} onChange={(e) => setFiltro({ tipo: e.target.value ? 'hora_especifica' : 'todos', hora: e.target.value })} className="bg-transparent text-base text-red-400 font-bold focus:outline-none cursor-pointer focus:text-red-300" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {cargando ? (
             <div className="col-span-full flex flex-col items-center justify-center py-24">
               <div className="w-16 h-16 border-4 border-red-900 border-t-red-500 rounded-full animate-spin mb-4"></div>
               <p className="text-red-400 font-bold tracking-widest animate-pulse">Sincronizando con el servidor...</p>
             </div>
          ) : jugadoresFiltrados.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center py-24 opacity-60">
              <span className="text-7xl mb-6">🪹</span>
              <p className="text-zinc-400 font-bold text-xl">No hay jugadores registrados o activos.</p>
            </div>
          ) : (
            jugadoresFiltrados.map((jugador) => {
              const estadoColor = obtenerEstadoVisual(jugador, horaActual);
              return (
                <div key={jugador.firebaseId} className="bg-zinc-900/80 backdrop-blur-xl border-2 border-red-950 hover:border-red-600/60 rounded-2xl p-6 relative overflow-hidden shadow-xl transition-all duration-500 hover:shadow-red-700/20 group">
                  <div className={`absolute top-0 left-0 w-2 h-full transition-colors duration-500 ${estadoColor === 'verde' ? 'bg-green-500 shadow-[0_0_15px_rgba(34,197,94,0.7)]' : estadoColor === 'rojo' ? 'bg-red-600 shadow-[0_0_15px_rgba(220,38,38,0.7)]' : 'bg-zinc-700'}`}></div>
                  <div className="flex justify-between items-start mb-4 pl-3">
                    <div>
                      <h3 className="font-black text-2xl text-white tracking-wider drop-shadow-sm">{jugador.nick}</h3>
                      <p className="text-xs text-zinc-400 font-mono mt-1 tracking-wider">ID: {jugador.id}</p>
                    </div>
                    <span className="flex h-5 w-5 relative" title={estadoColor === 'verde' ? 'Activo' : estadoColor === 'rojo' ? 'No disponible hoy' : 'Fuera de horario'}>
                      {estadoColor === 'verde' && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>}
                      <span className={`relative inline-flex rounded-full h-5 w-5 border-2 border-black/80 ${estadoColor === 'verde' ? 'bg-green-500' : estadoColor === 'rojo' ? 'bg-red-600' : 'bg-zinc-600'}`}></span>
                    </span>
                  </div>
                  <div className="mt-4 bg-black/60 p-4 rounded-xl text-base font-mono text-white border-2 border-red-950 group-hover:border-red-900/50 transition-colors">
                    {jugador.estadoDia === 'no_disponible' ? (
                      <p className="text-red-500 text-center font-black text-xs py-3 tracking-widest bg-red-950/30 rounded-lg">🚫 NO DISPONIBLE HOY</p>
                    ) : (
                      <div className="space-y-2">
                        {jugador.horarios.map((h, i) => (
                          <p key={i} className="flex items-center gap-3"><span className="text-red-500 text-xl">🕒</span> {h.inicio} <span className="text-zinc-700 font-black">-</span> {h.fin}</p>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="mt-6 flex gap-3 justify-end opacity-80 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => iniciarEdicion(jugador)} className="text-xs font-bold bg-zinc-800 hover:bg-zinc-700 px-5 py-2 rounded-lg text-zinc-100 transition-colors border-2 border-zinc-700/70 hover:border-red-900/40">Editar</button>
                    <button onClick={() => iniciarEliminacion(jugador)} className="text-xs font-bold bg-red-950/40 hover:bg-red-600 px-5 py-2 rounded-lg text-red-400 hover:text-white transition-colors border-2 border-red-900/60">Eliminar</button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </main>

      <button onClick={() => setMostrarModal(true)} className="fixed bottom-8 right-8 bg-gradient-to-r from-red-700 to-red-500 hover:from-red-600 hover:to-red-400 text-white w-20 h-20 rounded-full shadow-[0_0_30px_rgba(220,38,38,0.6)] flex items-center justify-center text-5xl font-extralight transition-all hover:scale-110 active:scale-95 z-40 border-4 border-red-400/30">+</button>

      {/* 🔐 BÓVEDA DE SEGURIDAD PERSONALIZADA PARA PIN */}
      {seguridad.abierto && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md flex items-center justify-center z-[60] p-4">
          <div className="bg-zinc-950 border-2 border-red-700/70 rounded-3xl w-full max-w-sm p-8 relative shadow-[0_0_60px_rgba(220,38,38,0.4)] flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-red-950/50 rounded-full flex items-center justify-center mb-5 border border-red-900/50 shadow-[0_0_20px_rgba(220,38,38,0.5)]"><span className="text-3xl">🔒</span></div>
            <h2 className="text-2xl font-black italic text-white mb-2 uppercase tracking-widest">Validación</h2>
            <p className="text-sm text-zinc-400 mb-6">Ingresa el PIN secreto de <br/><span className="text-white font-black text-lg">{seguridad.jugador.nick}</span></p>
            {seguridad.error && (<p className="text-red-400 font-bold mb-4 bg-red-950/40 px-4 py-2.5 rounded-lg text-xs border border-red-800/50 w-full animate-pulse tracking-wide">{seguridad.error}</p>)}
            <input type="password" value={seguridad.pin} onChange={(e) => setSeguridad({...seguridad, pin: e.target.value, error: ''})} onKeyDown={(e) => e.key === 'Enter' && procesarSeguridad()} autoFocus className="w-full bg-black/60 border-2 border-red-950 rounded-xl px-4 py-4 text-white focus:border-red-500 outline-none tracking-[1em] text-center text-3xl font-black mb-8" placeholder="****" />
            <div className="flex gap-3 w-full">
               <button onClick={() => setSeguridad({ abierto: false, accion: '', jugador: null, pin: '', error: ''})} className="flex-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 font-bold py-3.5 rounded-xl transition-colors border border-zinc-800">Cancelar</button>
               <button onClick={procesarSeguridad} className="flex-1 bg-gradient-to-r from-red-700 to-red-600 hover:from-red-500 text-white font-black py-3.5 rounded-xl shadow-[0_0_15px_rgba(220,38,38,0.3)] transition-transform active:scale-95">{seguridad.accion === 'editar' ? 'Verificar' : 'Eliminar'}</button>
            </div>
          </div>
        </div>
      )}

      {/* FORMULARIO PRINCIPAL */}
      {mostrarModal && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-xl flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border-2 border-red-700/70 rounded-3xl w-full max-w-lg p-9 relative max-h-[90vh] overflow-y-auto shadow-[0_0_60px_rgba(220,38,38,0.3)]">
            <button onClick={() => setMostrarModal(false)} className="absolute top-6 right-6 text-zinc-500 hover:text-red-500 text-3xl font-black transition-colors">×</button>
            <h2 className="text-3xl font-black italic text-white mb-6 border-b-2 border-red-900 pb-4 tracking-tighter drop-shadow-sm">{modoModal === 'crear' ? 'NUEVO JUGADOR' : 'EDITAR JUGADOR'}</h2>
            
            {error && (<div className="bg-red-950 border-2 border-red-600 text-red-300 px-5 py-4 rounded-xl mb-6 text-sm font-bold flex items-center gap-4"><span className="text-2xl">⚠️</span><p>{error}</p></div>)}

            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid grid-cols-2 gap-5">
                <div><label className="block text-xs font-black text-zinc-400 mb-2 uppercase tracking-widest">Nick en juego</label><input name="nick" value={formulario.nick} onChange={handleChange} type="text" placeholder="BRZ | Nombre" className="w-full bg-black/60 border-2 border-red-950 rounded-xl px-4 py-3 text-white focus:border-red-600 transition-colors outline-none text-base" /></div>
                <div><label className="block text-xs font-black text-zinc-400 mb-2 uppercase tracking-widest">ID (Números)</label><input name="id" value={formulario.id} onChange={handleChange} type="text" placeholder="12345678" className={`w-full bg-black/60 border-2 border-red-950 rounded-xl px-4 py-3 text-white focus:border-red-600 transition-colors outline-none text-base ${modoModal === 'editar' ? 'opacity-60 cursor-not-allowed' : ''}`} readOnly={modoModal === 'editar'} /></div>
              </div>

              <div className="bg-red-950/20 p-5 rounded-2xl border-2 border-red-900/60 flex items-center gap-4 hover:border-red-700/50 transition-colors">
                <input type="checkbox" id="noDisponible" className="w-5 h-5 accent-red-600 rounded cursor-pointer" checked={formulario.estadoDia === 'no_disponible'} onChange={(e) => setFormulario({...formulario, estadoDia: e.target.checked ? 'no_disponible' : 'disponible'})}/>
                <label htmlFor="noDisponible" className="text-base font-black text-red-100 hover:text-red-300 cursor-pointer transition-colors tracking-tight">Marcar como <span className="text-red-500 underline">NO DISPONIBLE</span> todo el día</label>
              </div>

              {formulario.estadoDia === 'disponible' && (
                <div className="space-y-5">
                  {formulario.horarios.map((horario, index) => (
                    <div key={index} className="bg-black/50 p-5 rounded-2xl border-2 border-red-950">
                      <div className="flex justify-between items-center mb-4"><label className="block text-xs font-black text-zinc-300 uppercase tracking-widest">Rango de Horario {index + 1}</label>{formulario.horarios.length > 1 && (<button type="button" onClick={() => eliminarRango(index)} className="text-red-500 hover:text-red-400 text-xs font-bold bg-red-500/10 px-3 py-1.5 rounded-lg">× Quitar</button>)}</div>
                      <div className="flex gap-4 items-center">
                        <div className="flex-1"><input type="time" value={horario.inicio} onChange={(e) => handleHorarioChange(index, 'inicio', e.target.value)} className="w-full bg-zinc-900 border-2 border-red-950 rounded-xl px-4 py-3 text-white focus:border-red-600 outline-none text-base font-bold" /></div>
                        <span className="text-red-500 font-black text-2xl">-</span>
                        <div className="flex-1"><input type="time" value={horario.fin} onChange={(e) => handleHorarioChange(index, 'fin', e.target.value)} className="w-full bg-zinc-900 border-2 border-red-950 rounded-xl px-4 py-3 text-white focus:border-red-600 outline-none text-base font-bold" /></div>
                      </div>
                    </div>
                  ))}
                  <button type="button" onClick={agregarRango} className="text-sm text-red-500 hover:text-red-400 font-black flex items-center gap-2 mt-2"><span className="text-3xl leading-none">+</span> Añadir otro rango</button>
                </div>
              )}

              {modoModal === 'crear' && (
                <div className="pt-3 border-t-2 border-red-900/40"><label className="block text-xs font-black text-zinc-500 mb-2 uppercase tracking-widest">Crea tu PIN de Seguridad</label><input name="pin" value={formulario.pin} onChange={handleChange} type="password" placeholder="Mínimo 4 números" className="w-full bg-black/60 border-2 border-red-950 rounded-xl px-4 py-3.5 text-white focus:border-red-600 transition-colors outline-none tracking-[1em] text-center text-2xl font-black" /><p className="text-xs text-zinc-600 mt-2 text-center">Necesitarás este PIN si deseas editar o eliminar tu perfil más adelante.</p></div>
              )}

              <button type="submit" className="w-full bg-gradient-to-r from-red-700 to-red-600 hover:from-red-600 hover:to-red-500 text-white font-black tracking-widest py-4 rounded-xl mt-8 shadow-[0_5px_20px_rgba(220,38,38,0.5)] transition-all transform active:scale-95 text-lg">
                {modoModal === 'crear' ? 'GUARDAR PERFIL' : 'GUARDAR CAMBIOS'}
              </button>
            </form>
          </div>
        </div>
      )}

      <footer className="max-w-7xl mx-auto px-5 py-12 mt-16 border-t-2 border-red-900/30 text-center relative z-1 bg-black/40 rounded-t-3xl backdrop-blur-sm">
        <p className="text-xl text-zinc-200 font-black italic tracking-widest">BRZ <span className="text-red-600">SPORT</span> - SISTEMA DE HORARIOS ELITE</p>
        <p className="text-sm text-zinc-500 mt-4 font-semibold tracking-wider">Copyright ZAREK © {new Date().getFullYear()} - Todos los Derechos Reservados</p>
      </footer>
    </div>
  );
}

export default App;