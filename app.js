//Conexión
const SUPABASE_URL = 'https://ztzwsvzgsmyxhecoyrov.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp0endzdnpnc215eGhlY295cm92Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MDI5MDMsImV4cCI6MjExMTM3ODkwM30.gEaqYSyumd4hIHX52xXZCwCuf1bf_cvnh_Qi0uxDN3k';
const CODIGO_SALA = 'IGO'; 

// Inicializar cliente 
const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);


let usuarioActual = null;
let listaUsuarios = [];


// Al cargar página
document.addEventListener('DOMContentLoaded', async () => {
  configurarEventosUI();
  await cargarUsuarios();

  // Revisar si el usuario ya había iniciado sesión antes en este navegador
  const sesionGuardada = localStorage.getItem('torneo_usuario_id');
  if (sesionGuardada) {
    const encontrado = listaUsuarios.find(u => u.id === parseInt(sesionGuardada));
    if (encontrado) {
      iniciarSesionExitoso(encontrado);
    }
  }
});


// Cambio de pestañas
function configurarEventosUI() {
  // Cambiar entre pestaña "Ya tengo usuario" y "Crear usuario"
  document.getElementById('tab-entrar').addEventListener('click', () => {
    document.getElementById('tab-entrar').classList.add('activo');
    document.getElementById('tab-registrar').classList.remove('activo');
    document.getElementById('form-entrar').classList.remove('oculto');
    document.getElementById('form-registrar').classList.add('oculto');
    document.getElementById('error-login').textContent = '';
  });

  document.getElementById('tab-registrar').addEventListener('click', () => {
    document.getElementById('tab-registrar').classList.add('activo');
    document.getElementById('tab-entrar').classList.remove('activo');
    document.getElementById('form-registrar').classList.remove('oculto');
    document.getElementById('form-entrar').classList.add('oculto');
    document.getElementById('error-login').textContent = '';
  });

// Botón Entrar
  document.getElementById('btn-login').addEventListener('click', () => {
    const nombreIngresado = document.getElementById('input-usuario-buscar').value.trim().toLowerCase();
    const pinIngresado = document.getElementById('input-pin').value.trim();
    const errorEl = document.getElementById('error-login');

    if (!nombreIngresado) {
      errorEl.textContent = 'Escribí o elegí tu usuario de la lista.';
      return;
    }

    const usuario = listaUsuarios.find(u => u.nombre.toLowerCase() === nombreIngresado);
    if (!usuario) {
      errorEl.textContent = 'Usuario no encontrado.';
      return;
    }

    if (usuario.pin !== pinIngresado) {
      errorEl.textContent = 'PIN incorrecto.';
      return;
    }

    iniciarSesionExitoso(usuario);
  });
  // Botón Crear Cuenta Nueva
  document.getElementById('btn-registrar').addEventListener('click', async () => {
    const nombre = document.getElementById('reg-nombre').value.trim();
    const pin = document.getElementById('reg-pin').value.trim();
    const codigo = document.getElementById('reg-codigo-sala').value.trim();
    const errorEl = document.getElementById('error-login');

    if (!nombre || pin.length !== 4 || isNaN(pin)) {
      errorEl.textContent = 'Ingresá un nombre y un PIN numérico de 4 dígitos.';
      return;
    }
    if (codigo.toUpperCase() !== CODIGO_SALA) {
      errorEl.textContent = 'Código de sala incorrecto.';
      return;
    }

    // Insertamos el usuario nuevo en Supabase (arranca con 1000 pts por defecto)
    const { data, error } = await db
      .from('usuarios')
      .insert([{ nombre: nombre, pin: pin }])
      .select()
      .single();

    if (error) {
      errorEl.textContent = 'Ese nombre ya está en uso o hubo un error.';
      return;
    }

    await cargarUsuarios();
    iniciarSesionExitoso(data);
  });

  // Botón Salir
  document.getElementById('btn-logout').addEventListener('click', () => {
    localStorage.removeItem('torneo_usuario_id');
    usuarioActual = null;
    document.getElementById('vista-app').classList.add('oculto');
    document.getElementById('vista-login').classList.remove('oculto');
    document.getElementById('input-pin').value = '';
  });

  // Botón Admin: Crear Nuevo Evento
  document.getElementById('btn-crear-evento').addEventListener('click', crearNuevoEvento);
}

async function iniciarSesionExitoso(usuario) {
  usuarioActual = usuario;
  localStorage.setItem('torneo_usuario_id', usuario.id);
  document.getElementById('error-login').textContent = '';

  // Ocultar login y mostrar aplicación
  document.getElementById('vista-login').classList.add('oculto');
  document.getElementById('vista-app').classList.remove('oculto');

  // Si es administrador, mostrar el panel de creación y rellenar checkboxes de equipos
  if (usuarioActual.es_admin) {
    document.getElementById('panel-admin').classList.remove('oculto');
    renderizarCheckboxesAdmin();
  } else {
    document.getElementById('panel-admin').classList.add('oculto');
  }

  actualizarBarraSuperior();
  await cargarTodoYRenderizar();
  suscribirTiempoReal();
}


//Cargar datos
async function cargarUsuarios() {
  const { data } = await db.from('usuarios').select('*').order('puntos_actuales', { ascending: false });
  if (!data) return;

  listaUsuarios = data;

  // Rellenar el datalist del buscador en Login
  const datalist = document.getElementById('lista-usuarios-opciones');
  datalist.innerHTML = '';

  [...listaUsuarios]
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
    .forEach(u => {
      const opt = document.createElement('option');
      opt.value = u.nombre;
      datalist.appendChild(opt);
    });

  // Si ya estamos logueados, refrescar nuestro saldo actual
  if (usuarioActual) {
    const actualizado = listaUsuarios.find(u => u.id === usuarioActual.id);
    if (actualizado) {
      usuarioActual = actualizado;
      actualizarBarraSuperior();
    }
  }
}

async function cargarTodoYRenderizar() {
  await cargarUsuarios();
  renderizarLeaderboard();
  if (usuarioActual?.es_admin) renderizarCheckboxesAdmin();

  // Traemos eventos, sus opciones y las apuestas realizadas
  const { data: eventos } = await db
    .from('eventos')
    .select('*, opciones(*)')
    .order('id', { ascending: false });

  const { data: apuestas } = await db.from('apuestas').select('*');

  renderizarEventos(eventos || [], apuestas || []);
}

function suscribirTiempoReal() {
  // Escucha cualquier cambio en eventos, apuestas o usuarios y actualiza la pantalla al instante
  db.channel('cambios-torneo')
    .on('postgres_changes', { event: '*', schema: 'public' }, () => {
      cargarTodoYRenderizar();
    })
    .subscribe();
}




//Render
function actualizarBarraSuperior() {
  document.getElementById('nombre-usuario-actual').textContent = usuarioActual.nombre;
  document.getElementById('puntos-usuario-actual').textContent = usuarioActual.puntos_actuales;
}

function renderizarLeaderboard() {
  const tbody = document.getElementById('tabla-leaderboard');
  tbody.innerHTML = '';

  listaUsuarios.forEach((u, index) => {
    const tr = document.createElement('tr');
    
    // Si sos admin, agregamos botones rápidos para sumar/restar 100 pts manualmente
    const controlesAdmin = usuarioActual.es_admin
      ? `<button class="btn-secundario" style="padding:2px 6px; margin-left:6px;" onclick="ajustarPuntos(${u.id}, 100)">+100</button>
         <button class="btn-secundario" style="padding:2px 6px;" onclick="ajustarPuntos(${u.id}, -100)">-100</button>`
      : '';

    tr.innerHTML = `
      <td>${index + 1}</td>
      <td>${u.nombre} ${u.id === usuarioActual.id ? '(Vos)' : ''} ${controlesAdmin}</td>
      <td class="texto-derecha"><strong>${u.puntos_actuales}</strong></td>
    `;
    tbody.appendChild(tr);
  });
}

function renderizarEventos(eventos, apuestas) {
  const contenedor = document.getElementById('lista-eventos');
  contenedor.innerHTML = '';

  if (eventos.length === 0) {
    contenedor.innerHTML = '<p class="subtitulo">Todavía no hay juegos creados.</p>';
    return;
  }

  eventos.forEach(ev => {
    // Ordenar opciones por ID para que Opción 1 siempre esté a la izquierda y Opción 2 a la derecha
    const opciones = ev.opciones.sort((a, b) => a.id - b.id);
    if (opciones.length < 2) return;

    const op1 = opciones[0];
    const op2 = opciones[1];

    // Calcular pozos para la barra porcentual estilo Twitch
    const apuestasEvento = apuestas.filter(a => a.evento_id === ev.id);
    const pozo1 = apuestasEvento.filter(a => a.opcion_id === op1.id).reduce((acc, a) => acc + a.monto, 0);
    const pozo2 = apuestasEvento.filter(a => a.opcion_id === op2.id).reduce((acc, a) => acc + a.monto, 0);
    const pozoTotal = pozo1 + pozo2;

    const pct1 = pozoTotal === 0 ? 50 : Math.round((pozo1 / pozoTotal) * 100);
    const pct2 = pozoTotal === 0 ? 50 : 100 - pct1;

    // Verificar si el usuario actual ya apostó en este evento
    const miApuesta = apuestasEvento.find(a => a.usuario_id === usuarioActual.id);

    const card = document.createElement('div');
    card.className = 'tarjeta-evento';

    // Etiqueta de estado
    let badgeEstado = `<span style="color: var(--color-exito); font-size: 0.8rem;">● ABIERTA</span>`;
    if (ev.estado === 'CERRADA') badgeEstado = `<span style="color: orange; font-size: 0.8rem;">● EN JUEGO (Cerrada)</span>`;
    if (ev.estado === 'FINALIZADA') badgeEstado = `<span style="color: var(--texto-secundario); font-size: 0.8rem;">✔ FINALIZADA</span>`;

    // Bloque de interacción según el estado del juego
    let bloqueAccion = '';
    if (ev.estado === 'ABIERTA' && !miApuesta) {
      bloqueAccion = `
        <div class="grupo-input" style="margin-top: 12px;">
          <input type="number" id="monto-${ev.id}" placeholder="Monto a apostar (ej: 100)" min="1" max="${usuarioActual.puntos_actuales}">
        </div>
        <div class="fila-dos-columnas">
          <button style="background: var(--color-opcion-1); color: white;" onclick="realizarApuesta(${ev.id}, ${op1.id})">Apostar a ${op1.descripcion}</button>
          <button style="background: var(--color-opcion-2); color: white;" onclick="realizarApuesta(${ev.id}, ${op2.id})">Apostar a ${op2.descripcion}</button>
        </div>
      `;
    } else if (miApuesta) {
      const opcionElegida = opciones.find(o => o.id === miApuesta.opcion_id);
      bloqueAccion = `<p style="margin-top:10px; font-size:0.9rem; color: var(--color-exito);">✅ Apostaste <strong>${miApuesta.monto} pts</strong> a: ${opcionElegida?.descripcion}</p>`;
    }

    // Controles exclusivos del Admin para este evento
    let bloqueAdmin = '';
    if (usuarioActual.es_admin && ev.estado !== 'FINALIZADA') {
      bloqueAdmin = `
        <div style="margin-top: 14px; padding-top: 10px; border-top: 1px dashed var(--borde); display: flex; flex-direction: column; gap: 6px;">
          <small style="color: var(--texto-secundario);">Controles Admin:</small>
          ${ev.estado === 'ABIERTA' ? `<button class="btn-secundario" onclick="cerrarApuestas(${ev.id})">🔒 Cerrar Apuestas (Empieza el juego)</button>` : ''}
          <div class="fila-dos-columnas">
            <button class="btn-secundario" onclick="declararGanador(${ev.id}, ${op1.id})">🏆 Ganó: ${op1.descripcion}</button>
            <button class="btn-secundario" onclick="declararGanador(${ev.id}, ${op2.id})">🏆 Ganó: ${op2.descripcion}</button>
          </div>
        </div>
      `;
    }

    // Mostrar quién ganó si ya terminó
    let cartelGanador = '';
    if (ev.estado === 'FINALIZADA') {
      const ganadora = opciones.find(o => o.id === ev.opcion_ganadora_id);
      cartelGanador = `<p style="margin-top: 8px; font-weight: bold; color: var(--color-exito);">🏆 Ganador: ${ganadora ? ganadora.descripcion : 'N/A'}</p>`;
    }

    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong>${ev.titulo}</strong>
        ${badgeEstado}
      </div>
      ${ev.premio_ganador > 0 ? `<small style="color: var(--color-primario);">🎁 Premio al equipo ganador: +${ev.premio_ganador} pts c/u</small>` : ''}
      
      <div style="display:flex; justify-content:space-between; font-size:0.85rem; margin-top:10px;">
        <span style="color: var(--color-opcion-1);">${op1.descripcion} (${pct1}% - ${pozo1} pts)</span>
        <span style="color: var(--color-opcion-2);">${op2.descripcion} (${pct2}% - ${pozo2} pts)</span>
      </div>

      <div class="barra-porcentaje">
        <div class="progreso-1" style="width: ${pct1}%"></div>
        <div class="progreso-2" style="width: ${pct2}%"></div>
      </div>

      ${bloqueAccion}
      ${cartelGanador}
      ${bloqueAdmin}
    `;

    contenedor.appendChild(card);
  });
}


//Supabase
async function realizarApuesta(eventoId, opcionId) {
  const input = document.getElementById(`monto-${eventoId}`);
  const monto = parseInt(input.value);

  if (!monto || monto <= 0) {
    alert('Ingresá un monto válido mayor a 0.');
    return;
  }

  // Llamamos a tu función SQL 'apostar'
  const { error } = await db.rpc('apostar', {
    p_usuario_id: usuarioActual.id,
    p_evento_id: eventoId,
    p_opcion_id: opcionId,
    p_monto: monto
  });

  if (error) {
    alert('Error: ' + error.message);
  } else {
    await cargarTodoYRenderizar();
  }
}

function renderizarCheckboxesAdmin() {
  const c1 = document.getElementById('checklist-opcion-1');
  const c2 = document.getElementById('checklist-opcion-2');
  c1.innerHTML = '';
  c2.innerHTML = '';

  listaUsuarios.forEach(u => {
    c1.innerHTML += `<label class="item-checkbox"><input type="checkbox" value="${u.id}"> ${u.nombre}</label>`;
    c2.innerHTML += `<label class="item-checkbox"><input type="checkbox" value="${u.id}"> ${u.nombre}</label>`;
  });
}

async function crearNuevoEvento() {
  const titulo = document.getElementById('nuevo-titulo').value.trim();
  const desc1 = document.getElementById('nueva-opcion-1').value.trim();
  const desc2 = document.getElementById('nueva-opcion-2').value.trim();
  const premio = parseInt(document.getElementById('nuevo-premio').value) || 0;

  if (!titulo || !desc1 || !desc2) {
    alert('Completá el título y las dos opciones.');
    return;
  }

  // 1. Insertar evento
  const { data: ev, error: errEv } = await db
    .from('eventos')
    .insert([{ titulo: titulo, premio_ganador: premio }])
    .select()
    .single();

  if (errEv) return alert('Error creando evento: ' + errEv.message);

  // 2. Insertar las 2 opciones
  const { data: ops, error: errOps } = await db
    .from('opciones')
    .insert([
      { evento_id: ev.id, descripcion: desc1 },
      { evento_id: ev.id, descripcion: desc2 }
    ])
    .select();

  if (errOps) return alert('Error creando opciones: ' + errOps.message);

  const op1 = ops[0];
  const op2 = ops[1];

  // 3. Si se seleccionaron participantes en configuración avanzada, guardarlos en opcion_participantes
  const checks1 = Array.from(document.querySelectorAll('#checklist-opcion-1 input:checked')).map(cb => ({
    opcion_id: op1.id,
    usuario_id: parseInt(cb.value)
  }));
  const checks2 = Array.from(document.querySelectorAll('#checklist-opcion-2 input:checked')).map(cb => ({
    opcion_id: op2.id,
    usuario_id: parseInt(cb.value)
  }));

  const participantes = [...checks1, ...checks2];
  if (participantes.length > 0) {
    await db.from('opcion_participantes').insert(participantes);
  }

  // Limpiar formulario
  document.getElementById('nuevo-titulo').value = '';
  document.getElementById('nueva-opcion-1').value = '';
  document.getElementById('nueva-opcion-2').value = '';
  document.getElementById('nuevo-premio').value = '0';

  await cargarTodoYRenderizar();
}

async function cerrarApuestas(eventoId) {
  await db.from('eventos').update({ estado: 'CERRADA' }).eq('id', eventoId);
  await cargarTodoYRenderizar();
}

async function declararGanador(eventoId, opcionGanadoraId) {
  if (!confirm('¿Confirmás que esta opción ganó? Se van a repartir los puntos automáticamente.')) return;

  // Llamamos a tu función SQL 'resolver_evento'
  const { error } = await db.rpc('resolver_evento', {
    p_evento_id: eventoId,
    p_opcion_ganadora_id: opcionGanadoraId
  });

  if (error) {
    alert('Error: ' + error.message);
  } else {
    await cargarTodoYRenderizar();
  }
}

async function ajustarPuntos(usuarioDestinoId, cantidad) {
  const { error } = await db.rpc('ajustar_puntos_admin', {
    p_admin_id: usuarioActual.id,
    p_usuario_destino_id: usuarioDestinoId,
    p_cantidad: cantidad
  });

  if (error) {
    alert('Error: ' + error.message);
  } else {
    await cargarTodoYRenderizar();
  }
}