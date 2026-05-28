/* ═══════════════════════════════════════════════
   MOTOCONTROL — script.js  v3.0 (Multi-usuario)
═══════════════════════════════════════════════ */

/* ══ SISTEMA DE USUARIOS ══ */

// Hash simple (no criptográfico, suficiente para uso local en taller)
function hashPass(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
        h = Math.imul(31, h) + str.charCodeAt(i) | 0;
    }
    return h.toString(16);
}

function getUsuarios() {
    return JSON.parse(localStorage.getItem('mc_usuarios') || '[]');
}
function saveUsuarios(arr) {
    localStorage.setItem('mc_usuarios', JSON.stringify(arr));
}

// Inicializar admin por defecto si no existe
function initUsuarios() {
    let usuarios = getUsuarios();
    if (!usuarios.find(u => u.rol === 'admin')) {
        usuarios.unshift({
            id: 'usr_admin',
            nombre: 'Sherman',
            usuario: 'sherman',
            passHash: hashPass('11/05/2007'),
            rol: 'admin'
        });
        saveUsuarios(usuarios);
    }
}

let usuarioActual = null;

function intentarLogin() {
    const user = document.getElementById('loginUser').value.trim().toLowerCase();
    const pass = document.getElementById('loginPass').value;
    const errEl = document.getElementById('loginError');
    errEl.textContent = '';

    if (!user || !pass) { errEl.textContent = 'Completa todos los campos.'; return; }

    const usuarios = getUsuarios();
    const found = usuarios.find(u => u.usuario.toLowerCase() === user && u.passHash === hashPass(pass));

    if (!found) {
        errEl.textContent = 'Usuario o contraseña incorrectos.';
        document.getElementById('loginPass').value = '';
        return;
    }

    usuarioActual = found;
    localStorage.setItem('mc_session', JSON.stringify({ id: found.id, ts: Date.now() }));
    document.getElementById('loginScreen').classList.add('hidden');
    aplicarPermisos();
    renderSidebarUser();
    renderDashboard();
    if (found.rol === 'admin') renderUsuarios();
    poblarSelectMecanicos();
}

function cerrarSesion() {
    usuarioActual = null;
    localStorage.removeItem('mc_session');
    document.getElementById('loginUser').value = '';
    document.getElementById('loginPass').value = '';
    document.getElementById('loginError').textContent = '';
    document.getElementById('loginScreen').classList.remove('hidden');
    // Volver al dashboard por si estaba en otra vista
    document.querySelectorAll('.view-section').forEach(s => s.classList.add('hidden'));
    document.getElementById('vista-dashboard')?.classList.remove('hidden');
}

function restaurarSesion() {
    const raw = localStorage.getItem('mc_session');
    if (!raw) return false;
    try {
        const sess = JSON.parse(raw);
        // Sesión válida por 8 horas
        if (Date.now() - sess.ts > 8 * 60 * 60 * 1000) { localStorage.removeItem('mc_session'); return false; }
        const usuarios = getUsuarios();
        const found = usuarios.find(u => u.id === sess.id);
        if (!found) return false;
        usuarioActual = found;
        return true;
    } catch { return false; }
}

function aplicarPermisos() {
    const esAdmin = usuarioActual?.rol === 'admin';
    // Mostrar/ocultar nav de usuarios (flex porque el nav-item usa flex)
    document.querySelectorAll('.admin-only').forEach(el => {
        el.style.display = esAdmin ? 'flex' : 'none';
    });
    // Mostrar/ocultar selector de mecánico (admin lo ve, mecánico no)
    const grp = document.getElementById('mecanicoFormGroup');
    if (grp) grp.style.display = esAdmin ? '' : 'none';
    // Ocultar botones de eliminar a mecánicos
    document.querySelectorAll('.btn-danger-sm').forEach(b => {
        b.style.display = esAdmin ? '' : 'none';
    });
}

function renderSidebarUser() {
    if (!usuarioActual) return;
    const u = usuarioActual;
    const initiales = u.nombre.split(' ').map(p => p[0]).join('').toUpperCase().slice(0, 2);
    const avatarClass = u.rol === 'admin' ? 'avatar-admin' : 'avatar-mecanico';
    const roleLabel = u.rol === 'admin' ? 'Administrador' : 'Mecánico';

    const avatarEl = document.getElementById('sidebarAvatar');
    const nameEl = document.getElementById('sidebarUserName');
    const roleEl = document.getElementById('sidebarUserRole');

    if (avatarEl) { avatarEl.className = `sidebar-avatar ${avatarClass}`; avatarEl.textContent = initiales; }
    if (nameEl) nameEl.textContent = u.nombre;
    if (roleEl) roleEl.textContent = roleLabel;
}

/* ══ GESTIÓN DE MECÁNICOS ══ */
function crearMecanico() {
    const nombre  = document.getElementById('nuevoNombre').value.trim();
    const usuario = document.getElementById('nuevoUser').value.trim().toLowerCase();
    const pass    = document.getElementById('nuevoPass').value;

    if (!nombre || !usuario || !pass) { toast('Completa todos los campos del mecánico.', 'error'); return; }
    if (pass.length < 4) { toast('La contraseña debe tener mínimo 4 caracteres.', 'error'); return; }

    const usuarios = getUsuarios();
    if (usuarios.find(u => u.usuario === usuario)) { toast('Ese nombre de usuario ya existe.', 'error'); return; }
    if (usuarios.filter(u => u.rol === 'mecanico').length >= 3) {
        toast('Límite de 3 mecánicos alcanzado.', 'error'); return;
    }

    usuarios.push({
        id: 'usr_' + Date.now(),
        nombre,
        usuario,
        passHash: hashPass(pass),
        rol: 'mecanico'
    });
    saveUsuarios(usuarios);

    document.getElementById('nuevoNombre').value = '';
    document.getElementById('nuevoUser').value = '';
    document.getElementById('nuevoPass').value = '';

    renderUsuarios();
    poblarSelectMecanicos();
    toast(`Mecánico "${nombre}" creado con éxito.`);
}

function eliminarMecanico(id) {
    const modal = document.getElementById('confirmModal');
    document.getElementById('confirmTitle').textContent = '¿Eliminar mecánico?';
    document.getElementById('confirmDesc').textContent = 'El usuario perderá acceso al sistema. Sus motos asignadas quedarán sin asignar.';
    modal.classList.remove('hidden');
    document.getElementById('confirmBtnAction').onclick = () => {
        let usuarios = getUsuarios();
        usuarios = usuarios.filter(u => u.id !== id);
        saveUsuarios(usuarios);
        // Desasignar motos
        motos.forEach(m => { if (m.mecanicoId === id) { m.mecanicoId = null; m.mecanicoNombre = null; } });
        save();
        cerrarConfirm();
        renderUsuarios();
        poblarSelectMecanicos();
        renderDashboard();
        toast('Mecánico eliminado.', 'error');
    };
}

function renderUsuarios() {
    const grid = document.getElementById('usuariosGrid');
    if (!grid) return;
    const usuarios = getUsuarios().filter(u => u.rol === 'mecanico');

    if (usuarios.length === 0) {
        grid.innerHTML = `<div class="empty-items" style="padding:30px; font-size:14px; color:var(--text-muted);">No hay mecánicos registrados aún. Usa el formulario de arriba para crear uno.</div>`;
        return;
    }

    grid.innerHTML = usuarios.map(u => {
        const initiales = u.nombre.split(' ').map(p => p[0]).join('').toUpperCase().slice(0, 2);
        const motosAsignadas = motos.filter(m => m.mecanicoId === u.id);
        const enTaller = motosAsignadas.filter(m => m.status === 'taller').length;
        const totalGenerado = motosAsignadas.reduce((s, m) => s + totalMoto(m), 0);

        return `
        <div class="usuario-card">
            <div class="usuario-card-header">
                <div class="usuario-avatar-lg avatar-mecanico">${initiales}</div>
                <div>
                    <div class="usuario-name">${esc(u.nombre)}</div>
                    <div class="usuario-role-badge badge-mecanico">Mecánico</div>
                    <div style="font-size:11px; color:var(--text-muted); margin-top:4px;">@${esc(u.usuario)}</div>
                </div>
            </div>
            <div class="usuario-stats">
                <div class="usuario-stat">
                    <div class="usuario-stat-val">${enTaller}</div>
                    <div class="usuario-stat-label">En taller</div>
                </div>
                <div class="usuario-stat">
                    <div class="usuario-stat-val" style="font-size:14px;">$${totalGenerado.toLocaleString('es-CO')}</div>
                    <div class="usuario-stat-label">Generado</div>
                </div>
            </div>
            <button class="btn-pass-usuario" onclick="abrirCambioPass('${u.id}', '${esc(u.nombre)}')">Cambiar contraseña</button>
            <button class="btn-danger-usuario" onclick="eliminarMecanico('${u.id}')">Eliminar acceso</button>
        </div>`;
    }).join('');
}

function poblarSelectMecanicos() {
    const sel = document.getElementById('mecanicoAsignado');
    if (!sel) return;
    const mecanicos = getUsuarios().filter(u => u.rol === 'mecanico');
    sel.innerHTML = `<option value="">Sin asignar</option>` +
        mecanicos.map(u => `<option value="${u.id}">${esc(u.nombre)}</option>`).join('');
}



const COLOR_MAP = {
    Negro:'#1a1a1a', Blanco:'#f0f0eb', Rojo:'#E74C3C', Azul:'#3498DB',
    Verde:'#2ECC71', Naranja:'#FF4D1C', Amarillo:'#F1C40F',
    Gris:'#7F8C8D', Plateado:'#BDC3C7', Vino:'#8B2635', Café:'#7B4F2E'
};

let motos               = JSON.parse(localStorage.getItem('motocontrol_motos') || '[]');
let motoActual          = null;
let modalFotos          = [];
let modalIdx            = 0;
let lineasMantenimiento = [];
let filtroActivo        = 'todos';
let vistaGrid           = false;
let ordenActual         = 'fecha';

/* ══ STORAGE ══ */
function save() {
    localStorage.setItem('motocontrol_motos', JSON.stringify(motos));
    verificarStorage();
}

/* ══ VERIFICAR ALMACENAMIENTO ══ */
function verificarStorage() {
    try {
        let bytes = 0;
        for (const k in localStorage) {
            if (Object.prototype.hasOwnProperty.call(localStorage, k)) {
                bytes += (localStorage[k].length + k.length) * 2;
            }
        }
        const pct = (bytes / (5 * 1024 * 1024)) * 100;
        const bar = document.getElementById('storageWarnBar');
        if (!bar) return;
        if (pct >= 75) {
            bar.classList.add('visible');
            bar.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            ⚠ Almacenamiento al ${Math.round(pct)}% — Haz un backup para no perder datos.
            <button class="storage-warn-btn" onclick="exportarDatos()">Backup ahora</button>`;
        } else {
            bar.classList.remove('visible');
        }
    } catch(e) {}
}

/* ══ COMPRIMIR IMAGEN ══ */
function comprimirImagen(file, maxWidth = 900, quality = 0.78) {
    return new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = e => {
            const img = new Image();
            img.onload = () => {
                const ratio  = Math.min(maxWidth / img.width, 1);
                const canvas = document.createElement('canvas');
                canvas.width  = Math.round(img.width  * ratio);
                canvas.height = Math.round(img.height * ratio);
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

/* ══ ALERTA DE ENTREGA ══ */
function alertaEntrega(m) {
    if (!m.fechaEntrega || m.status === 'lista') {
        return m.fechaEntrega ? `<div class="entrega-badge">📅 ${formatFechaEntrega(m.fechaEntrega)}</div>` : '';
    }
    const hoy    = new Date(); hoy.setHours(0,0,0,0);
    const entrega = new Date(m.fechaEntrega + 'T00:00:00');
    const dias   = Math.round((entrega - hoy) / (1000 * 60 * 60 * 24));
    if (dias < 0)  return `<span class="entrega-vencida">⚠ Vencida hace ${Math.abs(dias)}d</span>`;
    if (dias <= 2) return `<span class="entrega-proxima">⏰ Entrega en ${dias === 0 ? 'hoy' : dias + 'd'}</span>`;
    return `<div class="entrega-badge">📅 ${formatFechaEntrega(m.fechaEntrega)}</div>`;
}

/* ══ BACKUP / RESTAURAR ══ */
function exportarDatos() {
    const datos = {
        version: '4.0',
        fecha: new Date().toISOString(),
        motos:    JSON.parse(localStorage.getItem('motocontrol_motos') || '[]'),
        usuarios: getUsuarios()
    };
    const blob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `motocontrol_backup_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Backup descargado con éxito');
}

function importarDatos() {
    document.getElementById('importFileInput').click();
}

function procesarImportacion(input) {
    if (!input.files || !input.files[0]) return;
    const reader = new FileReader();
    reader.onload = e => {
        try {
            const datos = JSON.parse(e.target.result);
            if (!datos.motos || !Array.isArray(datos.motos)) throw new Error('Formato inválido');
            const modal = document.getElementById('confirmModal');
            document.getElementById('confirmTitle').textContent = '¿Restaurar este backup?';
            document.getElementById('confirmDesc').textContent  =
                `Se cargarán ${datos.motos.length} motos y ${datos.usuarios?.length || 0} usuarios. Los datos actuales se reemplazarán.`;
            modal.classList.remove('hidden');
            document.getElementById('confirmBtnAction').onclick = () => {
                localStorage.setItem('motocontrol_motos', JSON.stringify(datos.motos));
                if (datos.usuarios) saveUsuarios(datos.usuarios);
                motos = datos.motos;
                cerrarConfirm();
                renderDashboard();
                if (usuarioActual?.rol === 'admin') renderUsuarios();
                toast('Backup restaurado con éxito');
            };
        } catch {
            toast('Archivo inválido. Usa un backup de MotoControl.', 'error');
        }
    };
    reader.readAsText(input.files[0]);
    input.value = '';
}

/* ══ CAMBIAR CONTRASEÑA ══ */
let passTargetId = null;

function abrirCambioPass(userId, userName) {
    passTargetId = userId;
    document.getElementById('passModalTitle').textContent = `Cambiar contraseña — ${userName}`;
    document.getElementById('passNueva').value   = '';
    document.getElementById('passConfirm').value = '';
    document.getElementById('passError').textContent = '';
    document.getElementById('passModal').classList.remove('hidden');
}

function cerrarPassModal() {
    document.getElementById('passModal').classList.add('hidden');
    passTargetId = null;
}

function confirmarCambioPass() {
    const nueva   = document.getElementById('passNueva').value;
    const confirma = document.getElementById('passConfirm').value;
    const errEl   = document.getElementById('passError');
    if (nueva.length < 4)    { errEl.textContent = 'Mínimo 4 caracteres.'; return; }
    if (nueva !== confirma)  { errEl.textContent = 'Las contraseñas no coinciden.'; return; }
    const usuarios = getUsuarios();
    const idx = usuarios.findIndex(u => u.id === passTargetId);
    if (idx === -1) { errEl.textContent = 'Usuario no encontrado.'; return; }
    usuarios[idx].passHash = hashPass(nueva);
    saveUsuarios(usuarios);
    // Actualizar sesión actual si se cambia la propia
    if (usuarioActual?.id === passTargetId) {
        usuarioActual.passHash = usuarios[idx].passHash;
    }
    cerrarPassModal();
    toast('Contraseña actualizada');
}

/* ══ REASIGNAR MECÁNICO ══ */
function reasignarMecanico(motoId, nuevoMecId) {
    const moto = motos.find(m => m.id === motoId);
    if (!moto) return;
    const mecUser = nuevoMecId ? getUsuarios().find(u => u.id === nuevoMecId) : null;
    const anteriorNombre = moto.mecanicoNombre || 'Sin asignar';
    moto.mecanicoId     = nuevoMecId || null;
    moto.mecanicoNombre = mecUser ? mecUser.nombre : null;
    moto.bitacora.unshift({ fecha: fechaHora(),
        desc: `Reasignado de "${anteriorNombre}" a "${mecUser ? mecUser.nombre : 'Sin asignar'}".`, tipo: '' });
    if (motoActual && motoActual.id === motoId) motoActual = moto;
    syncMoto();
    renderSidebarDetalle();
    renderDashboard();
    toast('Mecánico reasignado');
}

/* ══ TOAST ══ */
function toast(msg, tipo = 'success') {
    const t = document.getElementById('toast');
    if (!t) return;
    t.innerHTML = msg;
    t.className = `toast ${tipo} show`;
    clearTimeout(t._tid);
    t._tid = setTimeout(() => { t.className = 'toast'; }, 3400);
}

/* ══ VALIDACIÓN ══ */
function validarCampo(id, errorId, reglas) {
    const input = document.getElementById(id);
    const error = document.getElementById(errorId);
    const val   = input ? input.value.trim() : '';
    for (const { test, msg } of reglas) {
        if (!test(val)) {
            if (input) input.classList.add('error');
            if (error) error.textContent = msg;
            return false;
        }
    }
    if (input) input.classList.remove('error');
    if (error) error.textContent = '';
    return true;
}

/* ══ NAVEGACIÓN ══ */
function cambiarVista(vistaId, itemMenu) {
    // Proteger vista de usuarios
    if (vistaId === 'usuarios' && usuarioActual?.rol !== 'admin') return;
    document.querySelectorAll('.view-section').forEach(s => s.classList.add('hidden'));
    document.getElementById('vista-' + vistaId)?.classList.remove('hidden');
    document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
    if (itemMenu) itemMenu.classList.add('active');
    if (vistaId === 'dashboard') renderDashboard();
    if (vistaId === 'usuarios') renderUsuarios();
    // Re-aplicar permisos al cambiar de vista (para el botón eliminar)
    aplicarPermisos();
}

function switchTab(tabId, btn) {
    document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
    document.getElementById('tab-' + tabId)?.classList.remove('hidden');
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
}

/* ══ FILTROS Y ORDEN ══ */
function setFiltro(f) {
    filtroActivo = f;
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    document.querySelector(`.filter-btn[data-f="${f}"]`)?.classList.add('active');
    renderLista();
}

function setOrden(o) { ordenActual = o; renderLista(); }

function toggleVista() {
    vistaGrid = !vistaGrid;
    const btn = document.getElementById('btnToggleVista');
    if (btn) {
        btn.classList.toggle('active', vistaGrid);
        btn.innerHTML = vistaGrid
            ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg> Lista`
            : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg> Grid`;
    }
    renderLista();
}

function motosFiltradas() {
    let arr = [...motos];
    // Mecánico solo ve sus motos asignadas
    if (usuarioActual && usuarioActual.rol === 'mecanico') {
        arr = arr.filter(m => m.mecanicoId === usuarioActual.id);
    }
    if (filtroActivo !== 'todos') arr = arr.filter(m => m.status === filtroActivo);
    const q = (document.getElementById('globalSearch')?.value || '').trim().toLowerCase();
    if (q) arr = arr.filter(m =>
        m.placa.toLowerCase().includes(q) ||
        m.marca.toLowerCase().includes(q) ||
        m.modelo.toLowerCase().includes(q) ||
        (m.cliente||'').toLowerCase().includes(q)
    );
    if (ordenActual === 'costo')  arr.sort((a,b) => totalMoto(b) - totalMoto(a));
    if (ordenActual === 'estado') arr.sort((a,b) => a.status.localeCompare(b.status));
    return arr;
}

function totalMoto(m) { return m.reparaciones.reduce((s,r) => s + r.precio, 0); }

/* ══ ANIMACIÓN CONTADORES ══ */
function animarContador(id, destino, prefijo = '', sufijo = '') {
    const el = document.getElementById(id);
    if (!el) return;
    const esMoneda = prefijo === '$';
    const duracion = 800;
    const inicio_t = performance.now();
    function step(t) {
        const p    = Math.min((t - inicio_t) / duracion, 1);
        const ease = 1 - Math.pow(1 - p, 3);
        const val  = Math.round(destino * ease);
        el.textContent = prefijo + (esMoneda ? val.toLocaleString('es-CO') : val) + sufijo;
        if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
}

/* ══ RENDER DASHBOARD ══ */
function renderDashboard() {
    const taller = motos.filter(m => m.status === 'taller').length;
    const listas = motos.filter(m => m.status === 'lista').length;
    const costos = motos.reduce((acc,m) => acc + totalMoto(m), 0);

    animarContador('countTaller',       taller);
    animarContador('countListas',       listas);
    animarContador('countPresupuestos', costos, '$');
    document.getElementById('totalMotosBadge').textContent = `${motos.length} vehículos`;
    renderLista();
}

function renderLista() {
    const listEl = document.getElementById('listaMotos');
    if (!listEl) return;
    const arr = motosFiltradas();

    if (arr.length === 0) {
        listEl.className = 'motos-list-wrap';
        listEl.innerHTML = `
            <div class="empty-state">
                <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
                <p>${motos.length === 0 ? 'No hay motocicletas registradas' : 'Sin resultados para este filtro'}</p>
                <small>${motos.length === 0 ? 'Usa "Registrar Moto" para comenzar' : 'Prueba con otro filtro o búsqueda'}</small>
            </div>`;
        return;
    }

    if (vistaGrid) {
        listEl.className = 'motos-grid-wrap';
        listEl.innerHTML = arr.map(crearCardGrid).join('');
    } else {
        listEl.className = 'motos-list-wrap';
        listEl.innerHTML = arr.map(crearFilaLista).join('');
    }
}

/* ══ FILA LISTA ══ */
function crearFilaLista(m) {
    const total       = totalMoto(m);
    const colorHex    = COLOR_MAP[m.color] || '#555';
    const completados = m.reparaciones.filter(r => r.completado).length;
    const totalRep    = m.reparaciones.length;
    const pct         = totalRep > 0 ? Math.round((completados / totalRep) * 100) : 0;

    const thumb = m.fotoPrincipal
        ? `<img src="${m.fotoPrincipal}" class="moto-thumb" alt="">`
        : `<div class="moto-thumb-placeholder" style="background:${colorHex}20; color:${colorHex};">
               <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
           </div>`;

    const entrega = m.fechaEntrega
        ? `<div class="entrega-badge">📅 ${formatFechaEntrega(m.fechaEntrega)}</div>`
        : '';

    return `
    <div class="moto-row-card" tabindex="0" onclick="verDetalle('${m.id}')">
        <div class="moto-thumb-wrap">${thumb}</div>
        <div>
            <div class="moto-name">${esc(m.marca)} ${esc(m.modelo)}</div>
            <div class="moto-sub">${esc(m.cliente || '—')} &nbsp;·&nbsp; ${m.anio}</div>
            ${m.mecanicoNombre ? `<div class="mecanico-badge">${esc(m.mecanicoNombre)}</div>` : ''}
        </div>
        <div>
            <div class="placa-block">${esc(m.placa)}</div>
        </div>
        <div>
            <span class="status-pill ${m.status}">${m.status === 'taller' ? 'En Taller' : 'Listo'}</span>
            ${alertaEntrega(m)}
        </div>
        <div>
            <div class="prog-wrap">
                <div class="prog-bar"><div class="prog-fill" style="width:${pct}%"></div></div>
                <span class="prog-label">${completados}/${totalRep} trabajos</span>
            </div>
        </div>
        <div>
            <div class="moto-name" style="color:var(--accent);">$${total.toLocaleString('es-CO')}</div>
            <div class="moto-sub">${totalRep} ítem${totalRep !== 1 ? 's' : ''}</div>
        </div>
        <div>
            <button class="btn-danger-sm" onclick="event.stopPropagation(); confirmarBorrado('${m.id}')">Eliminar</button>
        </div>
    </div>`;
}

/* ══ CARD GRID ══ */
function crearCardGrid(m) {
    const total       = totalMoto(m);
    const colorHex    = COLOR_MAP[m.color] || '#555';
    const completados = m.reparaciones.filter(r => r.completado).length;
    const totalRep    = m.reparaciones.length;
    const pct         = totalRep > 0 ? Math.round((completados / totalRep) * 100) : 0;

    const bg = m.fotoPrincipal
        ? `background-image:url('${m.fotoPrincipal}'); background-size:cover; background-position:center;`
        : `background:linear-gradient(135deg, ${colorHex}22, ${colorHex}08);`;

    const entrega = m.fechaEntrega
        ? `<div class="entrega-badge" style="margin-top:2px;">📅 ${formatFechaEntrega(m.fechaEntrega)}</div>`
        : '';

    return `
    <div class="moto-grid-card" tabindex="0" onclick="verDetalle('${m.id}')">
        <div class="grid-card-hero" style="${bg}">
            <span class="status-pill ${m.status}" style="position:absolute;top:12px;right:12px;">${m.status === 'taller' ? 'En Taller' : 'Listo'}</span>
            <div style="position:absolute;bottom:12px;left:12px;">
                <div class="placa-block" style="font-size:12px;">${esc(m.placa)}</div>
            </div>
        </div>
        <div class="grid-card-body">
            <div>
                <div class="moto-name" style="font-size:15px;">${esc(m.marca)} ${esc(m.modelo)}</div>
                <div class="moto-sub">${esc(m.cliente || 'Sin cliente')} · ${m.anio}</div>
                ${m.mecanicoNombre ? `<div class="mecanico-badge">${esc(m.mecanicoNombre)}</div>` : ''}
                ${alertaEntrega(m)}
            </div>
            <div class="prog-wrap">
                <div class="prog-bar"><div class="prog-fill" style="width:${pct}%"></div></div>
                <span class="prog-label">${completados}/${totalRep} completados</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px;">
                <span style="font-family:var(--font-display); font-size:17px; font-weight:700; color:var(--accent);">$${total.toLocaleString('es-CO')}</span>
                <button class="btn-danger-sm" onclick="event.stopPropagation(); confirmarBorrado('${m.id}')">✕</button>
            </div>
        </div>
    </div>`;
}

/* ══ MANTENIMIENTO DINÁMICO (REGISTRO) ══ */
function agregarItemMantenimiento() {
    const iN = document.getElementById('itemMantenimiento');
    const iP = document.getElementById('precioMantenimiento');
    if (!iN || !iP) return;
    const nombre = iN.value.trim();
    const precio = parseFloat(iP.value);
    if (!nombre || isNaN(precio) || precio <= 0) {
        toast('Ingresa nombre y valor válido', 'error'); return;
    }
    lineasMantenimiento.push({ nombre, precio });
    iN.value = ''; iP.value = '';
    renderizarListaMantenimiento();
}

function renderizarListaMantenimiento() {
    const c = document.getElementById('listaMantenimientoItems');
    if (!c) return;
    if (lineasMantenimiento.length === 0) {
        c.innerHTML = `<div class="empty-items">Sin repuestos cargados aún</div>`;
    } else {
        c.innerHTML = lineasMantenimiento.map((item, i) => `
            <div class="budget-item-row">
                <span>${esc(item.nombre)}</span>
                <div style="display:flex;align-items:center;gap:10px;">
                    <span class="budget-item-price">$${item.precio.toLocaleString('es-CO')}</span>
                    <button type="button" class="btn-remove-item" onclick="eliminarItemMantenimiento(${i})">✕</button>
                </div>
            </div>`).join('');
    }
    const total = lineasMantenimiento.reduce((s,i) => s + i.precio, 0);
    const el = document.getElementById('totalMantenimientoPreview');
    if (el) el.textContent = `$${total.toLocaleString('es-CO')}`;
}

function eliminarItemMantenimiento(i) {
    lineasMantenimiento.splice(i, 1);
    renderizarListaMantenimiento();
}

/* ══ GUARDAR MOTO ══ */
function guardarMoto(e) {
    e.preventDefault();
    const OKmarca   = validarCampo('marca',      'marcaError',      [{ test: v => v.length >= 2, msg: 'Mínimo 2 caracteres' }]);
    const OKmodelo  = validarCampo('modelo',     'modeloError',     [{ test: v => v.length >= 2, msg: 'Mínimo 2 caracteres' }]);
    const OKcliente = validarCampo('cliente',    'clienteError',    [{ test: v => v.length >= 2, msg: 'Mínimo 2 caracteres' }]);
    const OKplaca   = validarCampo('placa',      'placaError',      [
        { test: v => v.length >= 3, msg: 'Mínimo 3 caracteres' },
        { test: v => v === 'N/A' || /^[A-Z]{3}\d{2}[A-Z]$|^[A-Z]{3}\d{3}$/.test(v), msg: 'Placa inválida (Ej: ABC12D)' }
    ]);
    const OKanio    = validarCampo('anio',       'anioError',       [
        { test: v => !isNaN(parseInt(v)), msg: 'Año requerido' },
        { test: v => parseInt(v) >= 1960 && parseInt(v) <= new Date().getFullYear() + 1, msg: 'Año fuera de rango' }
    ]);
    const OKcc      = validarCampo('cilindrada', 'cilindradaError', [{ test: v => parseInt(v) > 40, msg: 'Cilindrada inválida' }]);
    const OKcolor   = validarCampo('color',      'colorError',      [{ test: v => v.length >= 3, msg: 'Color inválido' }]);

    if (!OKmarca || !OKmodelo || !OKcliente || !OKplaca || !OKanio || !OKcc || !OKcolor) {
        toast('Corrige los campos en rojo', 'error'); return;
    }

    // ── Validar placa duplicada ──
    const placaDuplicada = motos.find(m => m.placa === v('placa').toUpperCase());
    if (placaDuplicada) {
        const placaInput = document.getElementById('placa');
        const placaError = document.getElementById('placaError');
        if (placaInput) placaInput.classList.add('error');
        if (placaError) placaError.textContent = `Ya registrada: ${placaDuplicada.marca} ${placaDuplicada.modelo} (${placaDuplicada.cliente})`;
        toast('Esta placa ya está registrada en el sistema', 'error');
        return;
    }

    const repsIniciales = lineasMantenimiento.map(item => ({
        id: 'rep_' + Math.random().toString(36).substr(2,9),
        nombre: item.nombre, precio: item.precio,
        completado: false, fecha: fechaHora(), fotos: []
    }));

    // Leer foto si se subió
    const fotoInput = document.getElementById('fotoPrincipalInput');
    const fotoFile  = fotoInput && fotoInput.files && fotoInput.files[0] ? fotoInput.files[0] : null;

    const crearMoto = (fotoBase64) => {
        const mecId  = document.getElementById('mecanicoAsignado')?.value || null;
        const mecUser = mecId ? getUsuarios().find(u => u.id === mecId) : null;
        const nuevaMoto = {
            id:            'moto_' + Date.now(),
            marca:         v('marca'),
            modelo:        v('modelo'),
            cliente:       v('cliente'),
            telefono:      v('telefono'),
            anio:          parseInt(v('anio')),
            placa:         v('placa').toUpperCase(),
            cilindrada:    parseInt(v('cilindrada')),
            color:         v('color'),
            observaciones: v('observaciones'),
            fechaEntrega:  v('fechaEntrega') || null,
            fotoPrincipal: fotoBase64 || null,
            status:        'taller',
            fechaIngreso:  fechaHora(),
            reparaciones:  repsIniciales,
            mecanicoId:    mecId || null,
            mecanicoNombre: mecUser ? mecUser.nombre : null,
            bitacora:      [{ fecha: fechaHora(), desc: 'Ingreso al taller registrado.', tipo: 'accent' }]
        };

        if (repsIniciales.length > 0) {
            const tot = repsIniciales.reduce((s,r) => s+r.precio, 0);
            nuevaMoto.bitacora.push({ fecha: fechaHora(),
                desc: `${repsIniciales.length} repuesto(s) cargados. Total: $${tot.toLocaleString('es-CO')}.`, tipo: '' });
        }

        motos.unshift(nuevaMoto);
        save();
        document.getElementById('formMoto').reset();
        lineasMantenimiento = [];
        renderizarListaMantenimiento();
        toast('¡Vehículo registrado con éxito!');
        cambiarVista('dashboard', document.querySelector('.nav-item'));
    };

    if (fotoFile) {
        comprimirImagen(fotoFile).then(b64 => crearMoto(b64));
    } else {
        crearMoto(null);
    }
}

function v(id) { return document.getElementById(id)?.value.trim() || ''; }

/* ══ BORRADO ══ */
function confirmarBorrado(id) {
    const modal = document.getElementById('confirmModal');
    document.getElementById('confirmTitle').textContent = '¿Eliminar vehículo?';
    document.getElementById('confirmDesc').textContent  = 'Se borrarán todos los datos, fotos e historial.';
    modal.classList.remove('hidden');
    document.getElementById('confirmBtnAction').onclick = () => {
        motos = motos.filter(m => m.id !== id);
        save(); renderDashboard(); cerrarConfirm();
        toast('Vehículo eliminado', 'error');
    };
}
function cerrarConfirm() { document.getElementById('confirmModal')?.classList.add('hidden'); }

/* ══ DETALLE ══ */
function verDetalle(id) {
    const moto = motos.find(m => m.id === id);
    if (!moto) return;
    motoActual = moto;

    document.querySelectorAll('.view-section').forEach(s => s.classList.add('hidden'));
    document.getElementById('vista-detalle').classList.remove('hidden');

    renderSidebarDetalle();
    renderReparacionesTab();
    renderBitacora();
    switchTab('reparaciones', document.querySelector('.tab-btn'));
}

function renderSidebarDetalle() {
    const m    = motoActual;
    const side = document.getElementById('detSideInfo');
    const completados = m.reparaciones.filter(r => r.completado).length;
    const total       = m.reparaciones.length;
    const pct         = total > 0 ? Math.round((completados / total) * 100) : 0;
    const colorHex    = COLOR_MAP[m.color] || '#555';

    const heroBg = m.fotoPrincipal
        ? `background-image:url('${m.fotoPrincipal}'); background-size:cover; background-position:center;`
        : `background:linear-gradient(135deg,${colorHex}33,${colorHex}11);`;

    const progColor = pct === 100 ? 'var(--success)' : 'var(--accent)';

    side.innerHTML = `
        <div class="detail-hero" style="${heroBg}">
            <div class="detail-hero-overlay">
                <div class="placa-block" style="font-size:14px;">${esc(m.placa)}</div>
            </div>
            <label class="detail-foto-btn" title="Cambiar foto">
                <input type="file" accept="image/*" style="display:none;" onchange="cambiarFotoPrincipal(this)">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                Cambiar foto
            </label>
        </div>

        <div>
            <h3 style="font-family:var(--font-display);font-size:22px;font-weight:700;letter-spacing:0.02em;">${esc(m.marca)} ${esc(m.modelo)}</h3>
            <p style="color:var(--text-muted);font-size:13px;margin-top:3px;">${m.anio} &nbsp;·&nbsp; ${m.cilindrada}cc &nbsp;·&nbsp; ${esc(m.color)}</p>
        </div>

        <div class="detail-info-grid">
            <div class="detail-info-row"><span>Propietario</span><strong>${esc(m.cliente||'—')}</strong></div>
            <div class="detail-info-row"><span>Teléfono</span><strong>${esc(m.telefono||'—')}</strong></div>
            <div class="detail-info-row"><span>Ingreso</span><strong>${m.fechaIngreso}</strong></div>
            ${m.fechaEntrega ? `<div class="detail-info-row"><span>Entrega est.</span><strong>${alertaEntrega(m) || formatFechaEntrega(m.fechaEntrega)}</strong></div>` : ''}
        </div>

        ${usuarioActual?.rol === 'admin' ? (() => {
            const mecanicos = getUsuarios().filter(u => u.rol === 'mecanico');
            if (!mecanicos.length) return '';
            return `<div class="reasignar-wrap">
                <label>Mecánico Asignado</label>
                <select onchange="reasignarMecanico('${m.id}', this.value)" style="width:100%;">
                    <option value="">Sin asignar</option>
                    ${mecanicos.map(u => `<option value="${u.id}" ${m.mecanicoId === u.id ? 'selected' : ''}>${esc(u.nombre)}</option>`).join('')}
                </select>
            </div>`;
        })() : (m.mecanicoNombre ? `<div class="detail-info-row" style="margin-top:4px;"><span>Mecánico</span><strong><div class="mecanico-badge" style="margin:0;">${esc(m.mecanicoNombre)}</div></strong></div>` : '')}

        <div>
            <label style="font-size:10.5px;font-weight:700;letter-spacing:0.09em;text-transform:uppercase;color:var(--text-muted);display:block;margin-bottom:7px;">Estado del Servicio</label>
            <select id="cambioEstadoSelect" onchange="cambiarEstadoVehiculo(this.value)" style="width:100%;">
                <option value="taller" ${m.status==='taller'?'selected':''}>🔧 En Taller</option>
                <option value="lista"  ${m.status==='lista' ?'selected':''}>✅ Listo para Entrega</option>
            </select>
        </div>

        ${m.observaciones ? `
        <div class="detail-obs">
            <span style="font-size:10.5px;font-weight:700;letter-spacing:0.09em;text-transform:uppercase;color:var(--text-muted);">Notas de entrada</span>
            <p style="font-size:13px;color:var(--text);margin-top:6px;line-height:1.5;">${esc(m.observaciones)}</p>
        </div>` : ''}

        <div style="display:flex;flex-direction:column;gap:8px;margin-top:4px;">
            <button class="btn-primary" style="width:100%;" onclick="exportarPDF('${m.id}')">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                Exportar Orden PDF
            </button>
            <button class="btn-secondary" style="width:100%;" onclick="cambiarVista('dashboard')">‹ Volver al Panel</button>
        </div>
    `;
}

/* ══ BARRA PROGRESO EN DETALLE ══ */
function renderBarraProgreso() {
    const el = document.getElementById('detalleProgBarra');
    if (!el || !motoActual) return;
    const completados = motoActual.reparaciones.filter(r => r.completado).length;
    const total       = motoActual.reparaciones.length;
    const pct         = total > 0 ? Math.round((completados / total) * 100) : 0;
    const progColor   = pct === 100 ? 'var(--success)' : 'var(--accent)';

    if (total === 0) { el.innerHTML = ''; return; }

    el.innerHTML = `
        <div class="detalle-prog-header">
            <span class="detalle-prog-title">Progreso de reparación</span>
            <span class="detalle-prog-pct" style="color:${progColor};">${pct}%</span>
        </div>
        <div class="detalle-prog-bar-wrap">
            <div class="detalle-prog-bar-fill" style="width:0%; background:${progColor}; box-shadow:0 0 10px ${pct===100?'var(--success)':'var(--accent-glow)'};"></div>
        </div>
        <div class="detalle-prog-sub">
            <span>${completados} de ${total} trabajos completados</span>
            <span style="color:${progColor};">${total - completados} pendiente${total - completados !== 1 ? 's' : ''}</span>
        </div>`;

    // Animar la barra
    requestAnimationFrame(() => {
        const fill = el.querySelector('.detalle-prog-bar-fill');
        if (fill) fill.style.width = pct + '%';
    });
}

function cambiarFotoPrincipal(input) {
    if (!input.files || !input.files[0] || !motoActual) return;
    comprimirImagen(input.files[0]).then(b64 => {
        motoActual.fotoPrincipal = b64;
        syncMoto();
        renderSidebarDetalle();
        toast('Foto actualizada');
    });
}

function cambiarEstadoVehiculo(nuevoEst) {
    if (!motoActual) return;
    motoActual.status = nuevoEst;
    const txt = nuevoEst === 'lista' ? 'Servicio completado. Listo para retirar.' : 'Vehículo retornado a revisión.';
    motoActual.bitacora.unshift({ fecha: fechaHora(), desc: txt, tipo: 'accent' });
    syncMoto();
    toast('Estado actualizado');
}

/* ══ REPARACIONES ══ */
function renderReparacionesTab() {
    const list  = document.getElementById('reparacionesList');
    const mTot  = document.getElementById('totalTrabajosMonto');
    if (!list || !motoActual) return;

    const total = totalMoto(motoActual);
    if (mTot) mTot.textContent = `$${total.toLocaleString('es-CO')}`;

    renderBarraProgreso();

    if (motoActual.reparaciones.length === 0) {
        list.innerHTML = `<div class="empty-items" style="padding:24px;">Sin trabajos cargados en esta orden</div>`;
        return;
    }

    list.innerHTML = motoActual.reparaciones.map(r => `
        <div class="rep-row ${r.completado ? 'completado' : ''}">
            <div class="rep-info-col">
                <div class="rep-name">${esc(r.nombre)}</div>
                <div class="rep-meta">Cargado: ${r.fecha}</div>
                <div class="fotos-wrapper">
                    ${r.fotos.map((f,fi) => `<img src="${f}" class="foto-mini" onclick="abrirModalFoto('${r.id}',${fi})">`).join('')}
                    <label class="btn-camara">
                        <input type="file" accept="image/*" style="display:none;" onchange="procesarFotoReparacion(this,'${r.id}')">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                    </label>
                </div>
            </div>
            <div class="rep-actions-col">
                <span class="rep-price-tag">$${r.precio.toLocaleString('es-CO')}</span>
                <input type="checkbox" class="toggle-chk" ${r.completado?'checked':''} onchange="toggleReparacion('${r.id}',this.checked)">
                <button class="btn-icon-remove" onclick="eliminarReparacion('${r.id}')">✕</button>
            </div>
        </div>`).join('');
}

function agregarReparacion(e) {
    e.preventDefault();
    if (!motoActual) return;
    const nom = document.getElementById('repNombre').value.trim();
    const prc = parseFloat(document.getElementById('repPrecio').value);
    if (!nom || isNaN(prc) || prc <= 0) return;
    motoActual.reparaciones.push({
        id: 'rep_' + Math.random().toString(36).substr(2,9),
        nombre: nom, precio: prc, completado: false, fecha: fechaHora(), fotos: []
    });
    motoActual.bitacora.unshift({ fecha: fechaHora(), desc: `Agregado: "${nom}" — $${prc.toLocaleString('es-CO')}.`, tipo: '' });
    syncMoto();
    document.getElementById('formReparacion').reset();
    renderReparacionesTab();
    renderBitacora();
    renderSidebarDetalle();
    toast('Trabajo añadido');
}

function toggleReparacion(id, checked) {
    if (!motoActual) return;
    const rep = motoActual.reparaciones.find(r => r.id === id);
    if (!rep) return;
    rep.completado = checked;
    motoActual.bitacora.unshift({ fecha: fechaHora(),
        desc: checked ? `Finalizado: "${rep.nombre}".` : `Reabierto: "${rep.nombre}".`,
        tipo: checked ? 'accent' : '' });
    syncMoto();
    renderReparacionesTab();
    renderBitacora();
    renderSidebarDetalle();
}

function eliminarReparacion(id) {
    if (!motoActual) return;
    const rep = motoActual.reparaciones.find(r => r.id === id);
    if (!rep) return;
    motoActual.reparaciones = motoActual.reparaciones.filter(r => r.id !== id);
    motoActual.bitacora.unshift({ fecha: fechaHora(), desc: `Removido: "${rep.nombre}".`, tipo: '' });
    syncMoto();
    renderReparacionesTab();
    renderBitacora();
    renderSidebarDetalle();
    toast('Trabajo removido', 'error');
}

/* ══ BITÁCORA ══ */
function renderBitacora() {
    const list = document.getElementById('bitacoraList');
    if (!list || !motoActual) return;
    list.innerHTML = motoActual.bitacora.map(b => `
        <div class="timeline-item ${b.tipo||''}">
            <div class="timeline-date">${b.fecha}</div>
            <div class="timeline-desc">${esc(b.desc)}</div>
        </div>`).join('');
}

/* ══ FOTOS ══ */
function procesarFotoReparacion(input, repId) {
    if (!input.files || !input.files[0] || !motoActual) return;
    comprimirImagen(input.files[0]).then(b64 => {
        const rep = motoActual.reparaciones.find(r => r.id === repId);
        if (rep) {
            rep.fotos.push(b64);
            motoActual.bitacora.unshift({ fecha: fechaHora(), desc: `Foto adjunta a: "${rep.nombre}".`, tipo: '' });
            syncMoto(); renderReparacionesTab(); renderBitacora();
            toast('Foto guardada');
        }
    });
}

/* ══ LIGHTBOX ══ */
function abrirModalFoto(repId, idx) {
    if (!motoActual) return;
    const rep = motoActual.reparaciones.find(r => r.id === repId);
    if (!rep || !rep.fotos.length) return;
    modalFotos = rep.fotos; modalIdx = idx;
    document.getElementById('fotoModal').classList.remove('hidden');
    actualizarModalImagen();
}
function actualizarModalImagen() {
    document.getElementById('fotoModalImg').src = modalFotos[modalIdx];
    document.getElementById('modalCounter').textContent = `${modalIdx+1} / ${modalFotos.length}`;
}
function navModal(dir) {
    modalIdx = (modalIdx + dir + modalFotos.length) % modalFotos.length;
    actualizarModalImagen();
}
function cerrarModal() { document.getElementById('fotoModal')?.classList.add('hidden'); }

/* ══ EXPORTAR PDF ══ */
function exportarPDF(id) {
    const m = motos.find(x => x.id === id);
    if (!m) return;
    const total       = totalMoto(m);
    const completados = m.reparaciones.filter(r => r.completado).length;
    const pct         = Math.round((completados / Math.max(m.reparaciones.length, 1)) * 100);
    const filas = m.reparaciones.map(r =>
        `<tr style="border-bottom:1px solid #eee;">
            <td style="padding:8px 4px;">${r.completado ? '✅' : '⏳'} ${r.nombre}</td>
            <td style="padding:8px 4px;text-align:right;">$${r.precio.toLocaleString('es-CO')}</td>
         </tr>`).join('');

    const logoSvg = `<svg width="32" height="32" viewBox="0 0 24 24" fill="none"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="#FF4D1C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
    <title>Orden — ${m.placa}</title>
    <style>
        body{font-family:Arial,sans-serif;padding:32px;color:#111;max-width:740px;margin:auto;}
        .header{display:flex;align-items:center;gap:14px;margin-bottom:24px;padding-bottom:16px;border-bottom:2px solid #FF4D1C;}
        h1{color:#FF4D1C;font-size:26px;margin:0;line-height:1;}
        .subtitle{font-size:11px;color:#888;margin-top:3px;}
        .placa{display:inline-block;background:#F5C518;color:#111;font-weight:900;padding:6px 14px;border-radius:6px;font-size:18px;letter-spacing:.1em;margin-bottom:16px;}
        table{width:100%;border-collapse:collapse;margin-top:16px;}
        th{background:#f5f5f5;text-align:left;padding:10px 4px;font-size:12px;text-transform:uppercase;letter-spacing:.06em;}
        tfoot td{font-weight:700;font-size:16px;padding:10px 4px;border-top:2px solid #FF4D1C;}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:20px;}
        .info{background:#f9f9f9;padding:10px 14px;border-radius:8px;}
        .info span{font-size:10px;text-transform:uppercase;color:#888;display:block;}
        .info strong{font-size:14px;}
        .prog-wrap{margin-bottom:6px;}
        .prog{background:#eee;border-radius:99px;height:10px;margin-top:6px;}
        .prog-fill{background:#FF4D1C;height:10px;border-radius:99px;width:${pct}%;}
        .prog-label{font-size:11px;color:#888;margin-top:4px;}
        .footer{margin-top:40px;padding-top:16px;border-top:1px solid #eee;font-size:10px;color:#aaa;text-align:center;}
    </style></head><body>
    <div class="header">
        ${logoSvg}
        <div>
            <h1>MotoControl — Orden de Trabajo</h1>
            <div class="subtitle">Generado: ${fechaHora()}</div>
        </div>
    </div>
    <div class="placa">${m.placa}</div>
    <div class="grid">
        <div class="info"><span>Vehículo</span><strong>${m.marca} ${m.modelo} ${m.anio}</strong></div>
        <div class="info"><span>Propietario</span><strong>${m.cliente||'—'}</strong></div>
        <div class="info"><span>Teléfono</span><strong>${m.telefono||'—'}</strong></div>
        <div class="info"><span>Color / CC</span><strong>${m.color} / ${m.cilindrada}cc</strong></div>
        <div class="info"><span>Fecha Ingreso</span><strong>${m.fechaIngreso}</strong></div>
        <div class="info"><span>Entrega Estimada</span><strong>${m.fechaEntrega ? formatFechaEntrega(m.fechaEntrega) : '—'}</strong></div>
        <div class="info"><span>Estado</span><strong>${m.status === 'lista' ? '✅ Listo para Entrega' : '🔧 En Taller'}</strong></div>
    </div>
    <div class="prog-wrap">
        <div class="prog"><div class="prog-fill"></div></div>
        <div class="prog-label">${completados} de ${m.reparaciones.length} trabajos completados (${pct}%)</div>
    </div>
    ${m.observaciones ? `<div class="info" style="margin-bottom:16px;"><span>Observaciones</span><strong>${m.observaciones}</strong></div>` : ''}
    <table>
        <thead><tr><th>Trabajo / Repuesto</th><th style="text-align:right;">Valor</th></tr></thead>
        <tbody>${filas}</tbody>
        <tfoot><tr><td>TOTAL REPARACIÓN</td><td style="text-align:right;color:#FF4D1C;">$${total.toLocaleString('es-CO')}</td></tr></tfoot>
    </table>
    <div class="footer">MotoControl v2.0 &nbsp;·&nbsp; Documento generado el ${fechaHora()}</div>
    </body></html>`;

    const win = window.open('', '_blank');
    win.document.write(html);
    win.document.close();
    setTimeout(() => { win.print(); }, 400);
    toast('Orden lista para imprimir');
}

/* ══ BUSCADOR ══ */
function buscarGlobal() { renderLista(); }

/* ══ UTILS ══ */
function esc(str) {
    if (!str) return '';
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function fechaHora() {
    return new Date().toLocaleDateString('es-CO',
        { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' });
}
function formatFechaEntrega(f) {
    if (!f) return '—';
    // f es "YYYY-MM-DD"
    const [y,m,d] = f.split('-');
    const meses = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
    return `${parseInt(d)} ${meses[parseInt(m)-1]} ${y}`;
}
function syncMoto() {
    const idx = motos.findIndex(m => m.id === motoActual.id);
    if (idx !== -1) motos[idx] = motoActual;
    save();
}

/* ══ LISTENERS ══ */
window.addEventListener('DOMContentLoaded', () => {
    initUsuarios();

    // Intentar restaurar sesión activa
    if (restaurarSesion()) {
        document.getElementById('loginScreen').classList.add('hidden');
        aplicarPermisos();
        renderSidebarUser();
        if (usuarioActual.rol === 'admin') renderUsuarios();
        poblarSelectMecanicos();
    }

    renderDashboard();
    renderizarListaMantenimiento();
    ['marca','modelo','cliente','placa'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', () => {
            const el = document.getElementById(id);
            if (el && el.classList.contains('error') && el.value.trim().length >= 2) {
                el.classList.remove('error');
                const err = document.getElementById(id+'Error');
                if (err) err.textContent = '';
            }
        });
    });
    document.getElementById('loginPass')?.addEventListener('keydown', e => {
        if (e.key === 'Enter') intentarLogin();
    });
    document.getElementById('loginUser')?.addEventListener('keydown', e => {
        if (e.key === 'Enter') intentarLogin();
    });
    // Enter en campos de mantenimiento
    document.getElementById('precioMantenimiento')?.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); agregarItemMantenimiento(); }
    });
});

document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { cerrarModal(); cerrarConfirm(); cerrarPassModal(); }
});
