import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import TopHeader from '../components/TopHeader';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../services/api';

const ADMIN_ENDPOINTS = {
  computers: '/api/labs/computers',
  updateComputer: (id) => `/api/labs/computers/${id}`,
  peripherals: '/api/labs/equipment',
  updatePeripheral: (id) => `/api/labs/equipment/${id}`,
  assignments: '/api/labs/assignments',
  forceRelease: (id) => `/api/labs/assignments/${id}/release`,
  users: '/api/users',
  updateUserRole: (id) => `/api/users/${id}/role`,
  updateUserStatus: (id) => `/api/users/${id}/status`,
};

const LAB_OPTIONS = ['Lab-A', 'Lab-B', 'Redes'];
const OS_OPTIONS = ['Windows 11', 'Windows 10', 'Ubuntu 22.04', 'macOS'];
const PERIPHERAL_TYPES = ['Proyector', 'Impresora', 'Switch', 'Router', 'Regulador', 'Webcam'];
const INCLUDED_PERIPHERALS = ['Monitor', 'Teclado', 'Mouse'];
const STATUS_ORDER = { MANTENIMIENTO: 0, DISPONIBLE: 1, OCUPADA: 2 };

const padTwo = (num) => String(num).padStart(2, '0');

const normalizePeripherals = (val) => {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    return val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
};

const withCurrentOption = (options, current) =>
  current && !options.includes(current) ? [current, ...options] : options;

const formatHorario = (assignment) => {
  if (!assignment?.inicio) return 'Sin horario';
  const start = new Date(assignment.inicio);
  if (Number.isNaN(start.getTime())) return String(assignment.inicio);
  const hours = Number(assignment.horasUso) || 2;
  const end = new Date(start.getTime() + hours * 60 * 60 * 1000);
  const fmt = (d) => `${padTwo(d.getHours())}:${padTwo(d.getMinutes())}`;
  return `${fmt(start)} – ${fmt(end)}`;
};

const AdminScreen = ({ navigation }) => {
  const { user: currentUser } = useAuth();

  // 4 pestañas separadas: 'pcs' | 'perifericos' | 'monitor' | 'usuarios'
  const [activeTab, setActiveTab] = useState('pcs');
  const [loading, setLoading] = useState(true);

  // Datos cargados desde la API
  const [computers, setComputers] = useState([]);
  const [peripherals, setPeripherals] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [users, setUsers] = useState([]);
  const [usersError, setUsersError] = useState('');

  // 01 / Formulario Registrar Computadora + Control de mantenimiento + Edición
  const [pcForm, setPcForm] = useState({
    numeroInventario: '',
    laboratorio: 'Lab-A',
    especificaciones: '',
    sistemaOperativo: 'Windows 11',
    perifericosIncluidos: ['Monitor', 'Teclado', 'Mouse'],
  });
  const [savingPc, setSavingPc] = useState(false);
  const [pcQuery, setPcQuery] = useState('');
  const [pcStatusFilter, setPcStatusFilter] = useState('TODAS');
  const [togglingPcId, setTogglingPcId] = useState(null);

  const [editPcTarget, setEditPcTarget] = useState(null);
  const [editPcForm, setEditPcForm] = useState({
    numeroInventario: '',
    laboratorio: 'Lab-A',
    especificaciones: '',
    sistemaOperativo: 'Windows 11',
    perifericosIncluidos: [],
  });
  const [savingEditPc, setSavingEditPc] = useState(false);

  // 02 / Formulario Registrar Periférico + Buscador + Edición
  const [periphForm, setPeriphForm] = useState({
    tipo: 'Proyector',
    numeroSerie: '',
    laboratorio: 'Lab-A',
    marcaModelo: '',
  });
  const [savingPeriph, setSavingPeriph] = useState(false);
  const [periphQuery, setPeriphQuery] = useState('');

  const [editPeriphTarget, setEditPeriphTarget] = useState(null);
  const [editPeriphForm, setEditPeriphForm] = useState({
    tipo: 'Proyector',
    numeroSerie: '',
    laboratorio: 'Lab-A',
    marcaModelo: '',
  });
  const [savingEditPeriph, setSavingEditPeriph] = useState(false);

  // 03 / Monitor de asignaciones + Modal de liberación forzada
  const [assignQuery, setAssignQuery] = useState('');
  const [assignStatusFilter, setAssignStatusFilter] = useState('ASIGNADA');
  const [releaseTarget, setReleaseTarget] = useState(null);
  const [releaseMotivo, setReleaseMotivo] = useState('');
  const [releasingId, setReleasingId] = useState(null);

  // 04 / Usuarios del laboratorio, roles y alta/baja de cuentas
  const [userQuery, setUserQuery] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('Todos');
  const [pendingRoles, setPendingRoles] = useState({});
  const [savingRoles, setSavingRoles] = useState(false);
  const [togglingUserId, setTogglingUserId] = useState(null);

  // Modal selector reutilizable para formularios de registro
  const [pickerConfig, setPickerConfig] = useState(null);

  const isCurrentUser = (u) => {
    const uid = String(u?.id || u?._id || '');
    const myId = String(currentUser?.id || currentUser?._id || '');
    if (uid && myId && uid === myId) return true;
    if (
      u?.email &&
      currentUser?.email &&
      u.email.toLowerCase() === currentUser.email.toLowerCase()
    ) {
      return true;
    }
    return false;
  };

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setUsersError('');
    try {
      const [compRes, periphRes, assignRes, usersRes] = await Promise.allSettled([
        apiFetch(ADMIN_ENDPOINTS.computers),
        apiFetch(ADMIN_ENDPOINTS.peripherals),
        apiFetch(ADMIN_ENDPOINTS.assignments),
        apiFetch(ADMIN_ENDPOINTS.users),
      ]);

      if (compRes.status === 'fulfilled') {
        const d = compRes.value;
        setComputers(Array.isArray(d) ? d : d?.computers || d?.data || []);
      }

      if (periphRes.status === 'fulfilled') {
        const d = periphRes.value;
        setPeripherals(Array.isArray(d) ? d : d?.equipment || d?.peripherals || d?.data || []);
      }

      if (assignRes.status === 'fulfilled') {
        const d = assignRes.value;
        setAssignments(Array.isArray(d) ? d : d?.assignments || d?.data || []);
      }

      if (usersRes.status === 'fulfilled') {
        const d = usersRes.value;
        setUsers(Array.isArray(d) ? d : d?.users || d?.data || []);
      } else {
        setUsersError(usersRes.reason?.message || 'No se pudo cargar la lista de usuarios.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAdminData();
    }, [loadAdminData])
  );

  // KPIs calculados
  const totalEquipos = computers.length;
  const disponibles = computers.filter((c) => c.estatus === 'DISPONIBLE').length;
  const ocupadas = computers.filter((c) => c.estatus === 'OCUPADA').length;
  const mantto = computers.filter((c) => c.estatus === 'MANTENIMIENTO').length;

  // Toggle checkboxes de periféricos incluidos (alta)
  const toggleIncludedPeripheral = (item) => {
    setPcForm((prev) => {
      const exists = prev.perifericosIncluidos.includes(item);
      return {
        ...prev,
        perifericosIncluidos: exists
          ? prev.perifericosIncluidos.filter((p) => p !== item)
          : [...prev.perifericosIncluidos, item],
      };
    });
  };

  // Toggle checkboxes de periféricos incluidos (edición)
  const toggleEditIncludedPeripheral = (item) => {
    setEditPcForm((prev) => {
      const exists = prev.perifericosIncluidos.includes(item);
      return {
        ...prev,
        perifericosIncluidos: exists
          ? prev.perifericosIncluidos.filter((p) => p !== item)
          : [...prev.perifericosIncluidos, item],
      };
    });
  };

  // 01 / Guardar nueva computadora
  const handleCreateComputer = async () => {
    if (!pcForm.numeroInventario.trim() || !pcForm.especificaciones.trim()) {
      Alert.alert(
        'Campos obligatorios',
        'Ingresa el número de inventario y las especificaciones técnicas.'
      );
      return;
    }

    setSavingPc(true);
    try {
      await apiFetch(ADMIN_ENDPOINTS.computers, {
        method: 'POST',
        body: JSON.stringify({
          numeroInventario: pcForm.numeroInventario.trim(),
          laboratorio: pcForm.laboratorio,
          especificaciones: pcForm.especificaciones.trim(),
          sistemaOperativo: pcForm.sistemaOperativo,
          perifericosIncluidos: pcForm.perifericosIncluidos,
        }),
      });

      Alert.alert('Computadora registrada', `Equipo ${pcForm.numeroInventario.trim()} agregado.`);
      setPcForm({
        numeroInventario: '',
        laboratorio: pcForm.laboratorio,
        especificaciones: '',
        sistemaOperativo: 'Windows 11',
        perifericosIncluidos: ['Monitor', 'Teclado', 'Mouse'],
      });
      loadAdminData();
    } catch (error) {
      Alert.alert('Error al registrar computadora', error.message);
    } finally {
      setSavingPc(false);
    }
  };

  // Abrir modal de edición de computadora
  const openEditComputer = (pc) => {
    setEditPcTarget(pc);
    setEditPcForm({
      numeroInventario: pc.numeroInventario || '',
      laboratorio: pc.laboratorio || 'Lab-A',
      especificaciones: pc.especificaciones || '',
      sistemaOperativo: pc.sistemaOperativo || 'Windows 11',
      perifericosIncluidos: normalizePeripherals(pc.perifericosIncluidos),
    });
  };

  // Guardar edición de computadora (PATCH /api/labs/computers/{id})
  const handleSaveEditComputer = async () => {
    if (!editPcTarget) return;
    if (!editPcForm.numeroInventario.trim() || !editPcForm.especificaciones.trim()) {
      Alert.alert(
        'Campos obligatorios',
        'Ingresa el número de inventario y las especificaciones técnicas.'
      );
      return;
    }

    const pcId = editPcTarget.id || editPcTarget._id;
    setSavingEditPc(true);
    try {
      await apiFetch(ADMIN_ENDPOINTS.updateComputer(pcId), {
        method: 'PATCH',
        body: JSON.stringify({
          numeroInventario: editPcForm.numeroInventario.trim(),
          laboratorio: editPcForm.laboratorio,
          especificaciones: editPcForm.especificaciones.trim(),
          sistemaOperativo: editPcForm.sistemaOperativo,
          perifericosIncluidos: editPcForm.perifericosIncluidos,
        }),
      });

      Alert.alert(
        'Computadora actualizada',
        `Los cambios de ${editPcForm.numeroInventario.trim()} fueron guardados.`
      );
      setEditPcTarget(null);
      loadAdminData();
    } catch (error) {
      Alert.alert('Error al editar computadora', error.message);
    } finally {
      setSavingEditPc(false);
    }
  };

  // Cambiar estatus de PC entre MANTENIMIENTO y DISPONIBLE
  const handleToggleComputerStatus = (computer) => {
    const pcId = computer.id || computer._id;
    const isInMaintenance = computer.estatus === 'MANTENIMIENTO';
    const nextStatus = isInMaintenance ? 'DISPONIBLE' : 'MANTENIMIENTO';
    const pcLabel = computer.numeroInventario || `PC #${pcId}`;

    Alert.alert(
      isInMaintenance ? 'Habilitar equipo' : 'Enviar a mantenimiento',
      isInMaintenance
        ? `¿Pasar ${pcLabel} de MANTENIMIENTO a DISPONIBLE?`
        : `¿Cambiar ${pcLabel} a MANTENIMIENTO? Los estudiantes no podrán asignarla.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: isInMaintenance ? 'Pasar a DISPONIBLE' : 'Enviar a MANTENIMIENTO',
          onPress: async () => {
            setTogglingPcId(pcId);
            try {
              await apiFetch(ADMIN_ENDPOINTS.updateComputer(pcId), {
                method: 'PATCH',
                body: JSON.stringify({ estatus: nextStatus }),
              });
              Alert.alert('Estatus actualizado', `${pcLabel} ahora está ${nextStatus}.`);
              loadAdminData();
            } catch (error) {
              Alert.alert('Error al actualizar estatus', error.message);
            } finally {
              setTogglingPcId(null);
            }
          },
        },
      ]
    );
  };

  // 02 / Guardar nuevo periférico
  const handleCreatePeripheral = async () => {
    if (!periphForm.numeroSerie.trim() || !periphForm.marcaModelo.trim()) {
      Alert.alert('Campos obligatorios', 'Ingresa el número de serie y la marca/modelo.');
      return;
    }

    setSavingPeriph(true);
    try {
      await apiFetch(ADMIN_ENDPOINTS.peripherals, {
        method: 'POST',
        body: JSON.stringify({
          tipo: periphForm.tipo,
          numeroSerie: periphForm.numeroSerie.trim(),
          laboratorio: periphForm.laboratorio,
          marcaModelo: periphForm.marcaModelo.trim(),
        }),
      });

      Alert.alert('Periférico registrado', `${periphForm.tipo} registrado correctamente.`);
      setPeriphForm({
        tipo: periphForm.tipo,
        numeroSerie: '',
        laboratorio: periphForm.laboratorio,
        marcaModelo: '',
      });
      loadAdminData();
    } catch (error) {
      Alert.alert('Error al registrar periférico', error.message);
    } finally {
      setSavingPeriph(false);
    }
  };

  // Abrir modal de edición de periférico
  const openEditPeripheral = (item) => {
    setEditPeriphTarget(item);
    setEditPeriphForm({
      tipo: item.tipo || item.nombre || 'Proyector',
      numeroSerie: item.numeroSerie || item.serie || '',
      laboratorio: item.laboratorio || 'Lab-A',
      marcaModelo: item.marcaModelo || item.modelo || '',
    });
  };

  // Guardar edición de periférico (PATCH /api/labs/equipment/{id})
  const handleSaveEditPeripheral = async () => {
    if (!editPeriphTarget) return;
    if (!editPeriphForm.numeroSerie.trim() || !editPeriphForm.marcaModelo.trim()) {
      Alert.alert('Campos obligatorios', 'Ingresa el número de serie y la marca/modelo.');
      return;
    }

    const eqId = editPeriphTarget.id || editPeriphTarget._id;
    setSavingEditPeriph(true);
    try {
      await apiFetch(ADMIN_ENDPOINTS.updatePeripheral(eqId), {
        method: 'PATCH',
        body: JSON.stringify({
          tipo: editPeriphForm.tipo,
          numeroSerie: editPeriphForm.numeroSerie.trim(),
          laboratorio: editPeriphForm.laboratorio,
          marcaModelo: editPeriphForm.marcaModelo.trim(),
        }),
      });

      Alert.alert('Periférico actualizado', `${editPeriphForm.tipo} actualizado correctamente.`);
      setEditPeriphTarget(null);
      loadAdminData();
    } catch (error) {
      Alert.alert('Error al editar periférico', error.message);
    } finally {
      setSavingEditPeriph(false);
    }
  };

  // 03 / Confirmar liberación forzada
  const handleConfirmForceRelease = async () => {
    if (!releaseTarget) return;
    if (!releaseMotivo.trim()) {
      Alert.alert('Motivo requerido', 'Escribe el motivo de la liberación forzada.');
      return;
    }

    const assignmentId = releaseTarget.assignmentId || releaseTarget.id || releaseTarget._id;
    setReleasingId(assignmentId);

    try {
      await apiFetch(ADMIN_ENDPOINTS.forceRelease(assignmentId), {
        method: 'PATCH',
        body: JSON.stringify({
          reporteFalla: false,
          forzada: true,
          motivo: releaseMotivo.trim(),
          descripcionFalla: `Liberación forzada por TI: ${releaseMotivo.trim()}`,
        }),
      });

      Alert.alert('Sesión finalizada', 'El equipo fue liberado por administración.');
      setReleaseTarget(null);
      setReleaseMotivo('');
      loadAdminData();
    } catch (error) {
      Alert.alert('Error al liberar', error.message);
    } finally {
      setReleasingId(null);
    }
  };

  // 04 / Guardar cambios de roles
  const handleRoleSelect = (userId, currentRol, newRol) => {
    setPendingRoles((prev) => {
      const next = { ...prev };
      if (newRol === currentRol) {
        delete next[userId];
      } else {
        next[userId] = newRol;
      }
      return next;
    });
  };

  const handleSaveRoles = async () => {
    const entries = Object.entries(pendingRoles);
    if (entries.length === 0) {
      Alert.alert('Sin cambios', 'No has modificado ningún rol todavía.');
      return;
    }

    setSavingRoles(true);
    try {
      await Promise.all(
        entries.map(([userId, rol]) =>
          apiFetch(ADMIN_ENDPOINTS.updateUserRole(userId), {
            method: 'PATCH',
            body: JSON.stringify({ rol }),
          })
        )
      );

      Alert.alert('Roles actualizados', 'Los cambios de roles se guardaron correctamente.');
      setPendingRoles({});
      loadAdminData();
    } catch (error) {
      Alert.alert('Error al actualizar roles', error.message);
    } finally {
      setSavingRoles(false);
    }
  };

  // 04 / Activar o dar de baja usuario (PATCH /api/users/{id}/status)
  const handleToggleUserStatus = (u) => {
    const uid = String(u.id || u._id);
    const isActive = u.activo !== false && u.estatus !== 'Inactivo';
    const nextActive = !isActive;

    Alert.alert(
      isActive ? 'Dar de baja cuenta' : 'Reactivar cuenta',
      isActive
        ? `¿Deseas desactivar la cuenta de ${u.nombre || u.email}? Ya no podrá iniciar sesión.`
        : `¿Deseas reactivar la cuenta de ${u.nombre || u.email}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: isActive ? 'Dar de baja' : 'Reactivar',
          style: isActive ? 'destructive' : 'default',
          onPress: async () => {
            setTogglingUserId(uid);
            try {
              await apiFetch(ADMIN_ENDPOINTS.updateUserStatus(uid), {
                method: 'PATCH',
                body: JSON.stringify({ activo: nextActive }),
              });
              Alert.alert(
                'Cuenta actualizada',
                `${u.nombre || u.email} fue ${nextActive ? 'reactivada' : 'dada de baja'}.`
              );
              loadAdminData();
            } catch (error) {
              Alert.alert('Error al cambiar estatus', error.message);
            } finally {
              setTogglingUserId(null);
            }
          },
        },
      ]
    );
  };

  // Filtros en memoria
  const filteredComputers = [...computers]
    .filter((pc) => {
      const matchesStatus =
        pcStatusFilter === 'TODAS' || pc.estatus === pcStatusFilter;
      const q = pcQuery.trim().toLowerCase();
      if (!q) return matchesStatus;

      const text = [
        pc.numeroInventario,
        pc.laboratorio,
        pc.especificaciones,
        pc.estatus,
        pc.sistemaOperativo,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return matchesStatus && text.includes(q);
    })
    .sort((a, b) => (STATUS_ORDER[a.estatus] ?? 9) - (STATUS_ORDER[b.estatus] ?? 9));

  const filteredPeripherals = peripherals.filter((item) => {
    const q = periphQuery.trim().toLowerCase();
    if (!q) return true;

    const text = [
      item.tipo,
      item.nombre,
      item.marcaModelo,
      item.marca,
      item.modelo,
      item.numeroSerie,
      item.serie,
      item.laboratorio,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return text.includes(q);
  });

  const filteredAssignments = assignments.filter((item) => {
    const matchesStatus =
      assignStatusFilter === 'TODAS' || item.estatus === assignStatusFilter;
    const q = assignQuery.trim().toLowerCase();
    if (!q) return matchesStatus;

    const text = [
      item.pc,
      item.laboratorio,
      item.usuario,
      item.matricula,
      item.materia,
      item.numeroInventario,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return matchesStatus && text.includes(q);
  });

  const filteredUsers = users.filter((u) => {
    const isActive = u.activo !== false && u.estatus !== 'Inactivo';
    const matchesStatus =
      userStatusFilter === 'Todos' ||
      (userStatusFilter === 'Activo' && isActive) ||
      (userStatusFilter === 'Inactivo' && !isActive);

    const q = userQuery.trim().toLowerCase();
    if (!q) return matchesStatus;

    const text = [u.nombre, u.email, u.matricula, u.rol]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return matchesStatus && text.includes(q);
  });

  const pendingCount = Object.keys(pendingRoles).length;

  return (
    <View style={styles.screen}>
      <TopHeader
        showSearch={false}
        onProfilePress={() => navigation.navigate('Profile')}
      />

      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Título y botón refrescar */}
          <View style={styles.topRow}>
            <View>
              <Text style={styles.eyebrow}>PANEL ADMINISTRACIÓN TI</Text>
              <Text style={styles.pageTitle}>Control de Laboratorio</Text>
            </View>
            <TouchableOpacity style={styles.refreshBtn} onPress={loadAdminData}>
              <Ionicons name="refresh" size={18} color="#E10600" />
            </TouchableOpacity>
          </View>

          {/* 4 KPIs */}
          <View style={styles.kpiGrid}>
            <View style={styles.kpiCard}>
              <Text style={[styles.kpiNumber, { color: '#1E293B' }]}>
                {padTwo(totalEquipos)}
              </Text>
              <Text style={styles.kpiLabel}>Equipos</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={[styles.kpiNumber, { color: '#047857' }]}>
                {padTwo(disponibles)}
              </Text>
              <Text style={styles.kpiLabel}>Disponibles</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={[styles.kpiNumber, { color: '#B91C1C' }]}>
                {padTwo(ocupadas)}
              </Text>
              <Text style={styles.kpiLabel}>Ocupadas</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={[styles.kpiNumber, { color: '#B45309' }]}>
                {padTwo(mantto)}
              </Text>
              <Text style={styles.kpiLabel}>Mantto.</Text>
            </View>
          </View>

          {/* 4 Pestañas internas */}
          <View style={styles.segmentRow}>
            {[
              { key: 'pcs', label: 'PCs' },
              { key: 'perifericos', label: 'Periféricos' },
              { key: 'monitor', label: `Monitor (${ocupadas})` },
              { key: 'usuarios', label: 'Usuarios' },
            ].map((tab) => {
              const active = activeTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                  onPress={() => setActiveTab(tab.key)}
                >
                  <Text
                    style={[styles.segmentText, active && styles.segmentTextActive]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color="#E10600" />
              <Text style={styles.loadingText}>Cargando datos de administración...</Text>
            </View>
          ) : null}

          {/* PESTAÑA 1: COMPUTADORAS (01 ALTA + CONTROL Y EDICIÓN) */}
          {!loading && activeTab === 'pcs' ? (
            <>
              <View style={styles.card}>
                <Text style={styles.sectionEyebrow}>01 / REGISTRAR COMPUTADORA</Text>

                <Text style={styles.label}>Número de inventario *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ej. CMP-1013"
                  placeholderTextColor="#94A3B8"
                  value={pcForm.numeroInventario}
                  onChangeText={(text) =>
                    setPcForm((prev) => ({ ...prev, numeroInventario: text }))
                  }
                  autoCapitalize="characters"
                />

                <Text style={styles.label}>Laboratorio *</Text>
                <TouchableOpacity
                  style={styles.dropdown}
                  onPress={() =>
                    setPickerConfig({
                      title: 'Selecciona laboratorio',
                      options: LAB_OPTIONS,
                      selected: pcForm.laboratorio,
                      onSelect: (val) =>
                        setPcForm((prev) => ({ ...prev, laboratorio: val })),
                    })
                  }
                >
                  <Text style={styles.dropdownText}>{pcForm.laboratorio}</Text>
                  <Ionicons name="chevron-down" size={18} color="#64748B" />
                </TouchableOpacity>

                <Text style={styles.label}>Especificaciones técnicas *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Intel Core i5 · 16 GB RAM · SSD 512 GB"
                  placeholderTextColor="#94A3B8"
                  value={pcForm.especificaciones}
                  onChangeText={(text) =>
                    setPcForm((prev) => ({ ...prev, especificaciones: text }))
                  }
                />

                <Text style={styles.label}>Sistema operativo</Text>
                <TouchableOpacity
                  style={styles.dropdown}
                  onPress={() =>
                    setPickerConfig({
                      title: 'Sistema operativo',
                      options: OS_OPTIONS,
                      selected: pcForm.sistemaOperativo,
                      onSelect: (val) =>
                        setPcForm((prev) => ({ ...prev, sistemaOperativo: val })),
                    })
                  }
                >
                  <Text style={styles.dropdownText}>{pcForm.sistemaOperativo}</Text>
                  <Ionicons name="chevron-down" size={18} color="#64748B" />
                </TouchableOpacity>

                <Text style={styles.label}>Periféricos incluidos</Text>
                <View style={styles.checkboxGroup}>
                  {INCLUDED_PERIPHERALS.map((item) => {
                    const checked = pcForm.perifericosIncluidos.includes(item);
                    return (
                      <TouchableOpacity
                        key={item}
                        style={styles.checkboxItem}
                        onPress={() => toggleIncludedPeripheral(item)}
                      >
                        <View style={[styles.checkboxBox, checked && styles.checkboxChecked]}>
                          {checked ? (
                            <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                          ) : null}
                        </View>
                        <Text style={styles.checkboxLabel}>{item}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, savingPc && styles.btnDisabled]}
                  onPress={handleCreateComputer}
                  disabled={savingPc}
                >
                  {savingPc ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>+ Registrar computadora</Text>
                  )}
                </TouchableOpacity>
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionEyebrow}>
                  CONTROL Y EDICIÓN DE COMPUTADORAS ({filteredComputers.length}
                  {pcQuery.trim() || pcStatusFilter !== 'TODAS'
                    ? ` de ${computers.length}`
                    : ''}
                  )
                </Text>

                <View style={styles.searchBox}>
                  <Ionicons name="search-outline" size={16} color="#64748B" />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Buscar inventario, laboratorio o specs..."
                    placeholderTextColor="#94A3B8"
                    value={pcQuery}
                    onChangeText={setPcQuery}
                  />
                  {pcQuery.length > 0 ? (
                    <TouchableOpacity onPress={() => setPcQuery('')}>
                      <Ionicons name="close-circle" size={17} color="#94A3B8" />
                    </TouchableOpacity>
                  ) : null}
                </View>

                <View style={styles.filterChipsRow}>
                  {[
                    { key: 'TODAS', label: 'Todas' },
                    { key: 'MANTENIMIENTO', label: `Mantto. (${mantto})` },
                    { key: 'DISPONIBLE', label: `Disp. (${disponibles})` },
                  ].map((f) => (
                    <TouchableOpacity
                      key={f.key}
                      style={[
                        styles.miniChip,
                        pcStatusFilter === f.key && styles.miniChipActive,
                      ]}
                      onPress={() => setPcStatusFilter(f.key)}
                    >
                      <Text
                        style={[
                          styles.miniChipText,
                          pcStatusFilter === f.key && styles.miniChipTextActive,
                        ]}
                      >
                        {f.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {filteredComputers.length === 0 ? (
                  <Text style={styles.emptyText}>
                    No hay computadoras que coincidan con el filtro.
                  </Text>
                ) : (
                  filteredComputers.map((pc) => {
                    const pcId = pc.id || pc._id;
                    const isMantto = pc.estatus === 'MANTENIMIENTO';
                    const isDisp = pc.estatus === 'DISPONIBLE';
                    const isBusy = togglingPcId === pcId;

                    const badgeStyle = isDisp
                      ? styles.pillActive
                      : isMantto
                      ? styles.pillWarn
                      : styles.pillBusy;
                    const badgeTextStyle = isDisp
                      ? styles.pillActiveText
                      : isMantto
                      ? styles.pillWarnText
                      : styles.pillBusyText;

                    return (
                      <View
                        key={String(pcId)}
                        style={[styles.listCard, isMantto && styles.listCardWarn]}
                      >
                        <View style={styles.listCardHeader}>
                          <View style={styles.flex}>
                            <Text style={styles.listPrimary}>
                              {pc.numeroInventario || `PC #${pcId}`}
                            </Text>
                            <Text style={styles.listSecondary}>
                              {pc.laboratorio || 'Laboratorio UTR'}
                              {pc.sistemaOperativo ? ` · ${pc.sistemaOperativo}` : ''}
                            </Text>
                          </View>
                          <View style={[styles.statusPill, badgeStyle]}>
                            <Text style={[styles.statusPillText, badgeTextStyle]}>
                              {pc.estatus}
                            </Text>
                          </View>
                        </View>

                        {pc.especificaciones ? (
                          <Text style={styles.listMeta}>{pc.especificaciones}</Text>
                        ) : null}

                        <View style={styles.cardActionsRow}>
                          <TouchableOpacity
                            style={styles.editBtn}
                            onPress={() => openEditComputer(pc)}
                          >
                            <Ionicons name="create-outline" size={14} color="#334155" />
                            <Text style={styles.editBtnText}>Editar</Text>
                          </TouchableOpacity>

                          {isMantto || isDisp ? (
                            <TouchableOpacity
                              style={[
                                styles.flex,
                                isMantto ? styles.greenBtnInline : styles.outlineAmberBtnInline,
                                isBusy && styles.btnDisabled,
                              ]}
                              onPress={() => handleToggleComputerStatus(pc)}
                              disabled={isBusy}
                            >
                              {isBusy ? (
                                <ActivityIndicator
                                  size="small"
                                  color={isMantto ? '#FFFFFF' : '#B45309'}
                                />
                              ) : (
                                <Text
                                  style={
                                    isMantto
                                      ? styles.greenBtnText
                                      : styles.outlineAmberBtnText
                                  }
                                >
                                  {isMantto
                                    ? 'Pasar a DISPONIBLE'
                                    : 'A MANTENIMIENTO'}
                                </Text>
                              )}
                            </TouchableOpacity>
                          ) : (
                            <View style={styles.occupiedHintBox}>
                              <Text style={styles.closedBadgeInline}>
                                Ocupada · Libera en Monitor
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            </>
          ) : null}

          {/* PESTAÑA 2: PERIFÉRICOS (02 ALTA + BUSCADOR + EDICIÓN) */}
          {!loading && activeTab === 'perifericos' ? (
            <View style={styles.card}>
              <Text style={styles.sectionEyebrow}>02 / REGISTRAR EQUIPO PERIFÉRICO</Text>

              <Text style={styles.label}>Tipo de equipo *</Text>
              <TouchableOpacity
                style={styles.dropdown}
                onPress={() =>
                  setPickerConfig({
                    title: 'Tipo de equipo',
                    options: PERIPHERAL_TYPES,
                    selected: periphForm.tipo,
                    onSelect: (val) => setPeriphForm((prev) => ({ ...prev, tipo: val })),
                  })
                }
              >
                <Text style={styles.dropdownText}>{periphForm.tipo}</Text>
                <Ionicons name="chevron-down" size={18} color="#64748B" />
              </TouchableOpacity>

              <Text style={styles.label}>Número de serie *</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej. EP-X49-00281"
                placeholderTextColor="#94A3B8"
                value={periphForm.numeroSerie}
                onChangeText={(text) =>
                  setPeriphForm((prev) => ({ ...prev, numeroSerie: text }))
                }
                autoCapitalize="characters"
              />

              <Text style={styles.label}>Laboratorio *</Text>
              <TouchableOpacity
                style={styles.dropdown}
                onPress={() =>
                  setPickerConfig({
                    title: 'Selecciona laboratorio',
                    options: LAB_OPTIONS,
                    selected: periphForm.laboratorio,
                    onSelect: (val) =>
                      setPeriphForm((prev) => ({ ...prev, laboratorio: val })),
                  })
                }
              >
                <Text style={styles.dropdownText}>{periphForm.laboratorio}</Text>
                <Ionicons name="chevron-down" size={18} color="#64748B" />
              </TouchableOpacity>

              <Text style={styles.label}>Marca y modelo *</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej. Epson PowerLite X49"
                placeholderTextColor="#94A3B8"
                value={periphForm.marcaModelo}
                onChangeText={(text) =>
                  setPeriphForm((prev) => ({ ...prev, marcaModelo: text }))
                }
              />

              <TouchableOpacity
                style={[styles.primaryBtn, savingPeriph && styles.btnDisabled]}
                onPress={handleCreatePeripheral}
                disabled={savingPeriph}
              >
                {savingPeriph ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>+ Registrar periférico</Text>
                )}
              </TouchableOpacity>

              <Text style={[styles.sectionEyebrow, { marginTop: 20, marginBottom: 10 }]}>
                PERIFÉRICOS REGISTRADOS ({filteredPeripherals.length}
                {periphQuery.trim() ? ` de ${peripherals.length}` : ''})
              </Text>

              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={16} color="#64748B" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Buscar tipo, serie, marca o laboratorio..."
                  placeholderTextColor="#94A3B8"
                  value={periphQuery}
                  onChangeText={setPeriphQuery}
                />
                {periphQuery.length > 0 ? (
                  <TouchableOpacity onPress={() => setPeriphQuery('')}>
                    <Ionicons name="close-circle" size={17} color="#94A3B8" />
                  </TouchableOpacity>
                ) : null}
              </View>

              {filteredPeripherals.length === 0 ? (
                <Text style={styles.emptyText}>
                  {periphQuery.trim()
                    ? `No hay periféricos que coincidan con "${periphQuery}".`
                    : 'No hay periféricos registrados.'}
                </Text>
              ) : (
                filteredPeripherals.map((item, idx) => (
                  <View key={String(item.id || item._id || idx)} style={styles.listCard}>
                    <View style={styles.listCardHeader}>
                      <Text style={[styles.listPrimary, styles.flex]}>
                        {item.tipo || item.nombre || 'Periférico'}
                        {item.marcaModelo || item.modelo
                          ? ` · ${item.marcaModelo || item.modelo}`
                          : ''}
                      </Text>
                      <Text style={styles.scheduleText}>{item.laboratorio || '---'}</Text>
                    </View>
                    <Text style={styles.listSecondary}>
                      Serie: {item.numeroSerie || item.serie || '---'}
                    </Text>

                    <View style={styles.cardActionsRow}>
                      <TouchableOpacity
                        style={styles.editBtn}
                        onPress={() => openEditPeripheral(item)}
                      >
                        <Ionicons name="create-outline" size={14} color="#334155" />
                        <Text style={styles.editBtnText}>Editar periférico</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}
            </View>
          ) : null}

          {/* PESTAÑA 3: 03 MONITOR DE ASIGNACIONES */}
          {!loading && activeTab === 'monitor' ? (
            <View style={styles.card}>
              <Text style={styles.sectionEyebrow}>03 / MONITOR DE ASIGNACIONES</Text>

              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={16} color="#64748B" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Buscar usuario, matrícula o inventario..."
                  placeholderTextColor="#94A3B8"
                  value={assignQuery}
                  onChangeText={setAssignQuery}
                />
                {assignQuery.length > 0 ? (
                  <TouchableOpacity onPress={() => setAssignQuery('')}>
                    <Ionicons name="close-circle" size={17} color="#94A3B8" />
                  </TouchableOpacity>
                ) : null}
              </View>

              <View style={styles.filterChipsRow}>
                {[
                  { key: 'ASIGNADA', label: 'Estado: Ocupadas' },
                  { key: 'TODAS', label: 'Todas' },
                ].map((f) => (
                  <TouchableOpacity
                    key={f.key}
                    style={[
                      styles.miniChip,
                      assignStatusFilter === f.key && styles.miniChipActive,
                    ]}
                    onPress={() => setAssignStatusFilter(f.key)}
                  >
                    <Text
                      style={[
                        styles.miniChipText,
                        assignStatusFilter === f.key && styles.miniChipTextActive,
                      ]}
                    >
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {filteredAssignments.length === 0 ? (
                <Text style={styles.emptyText}>
                  No hay asignaciones que coincidan con el filtro.
                </Text>
              ) : (
                filteredAssignments.map((item) => {
                  const id = item.assignmentId || item.id || item._id;
                  const isActive = item.estatus === 'ASIGNADA';
                  return (
                    <View key={String(id)} style={styles.listCard}>
                      <View style={styles.listCardHeader}>
                        <View style={styles.flex}>
                          <Text style={styles.listPrimary}>
                            {item.pc || item.numeroInventario || `PC #${item.computerId}`}
                          </Text>
                          <Text style={styles.listSecondary}>
                            {item.laboratorio || 'Laboratorio UTR'}
                          </Text>
                        </View>
                        <Text style={styles.scheduleText}>{formatHorario(item)}</Text>
                      </View>

                      <Text style={styles.listMeta}>
                        <Text style={styles.bold}>Usuario: </Text>
                        {item.usuario || 'Estudiante'}{' '}
                        {item.matricula ? `(${item.matricula})` : ''}
                      </Text>
                      <Text style={styles.listMeta}>
                        <Text style={styles.bold}>Materia: </Text>
                        {item.materia || 'Sin materia'}
                      </Text>

                      {isActive ? (
                        <TouchableOpacity
                          style={styles.outlineRedBtn}
                          onPress={() => {
                            setReleaseTarget(item);
                            setReleaseMotivo('');
                          }}
                        >
                          <Text style={styles.outlineRedBtnText}>Forzar liberación</Text>
                        </TouchableOpacity>
                      ) : (
                        <Text style={styles.closedBadge}>Sesión finalizada</Text>
                      )}
                    </View>
                  );
                })
              )}

              <View style={styles.warningNote}>
                <Ionicons name="information-circle-outline" size={16} color="#92400E" />
                <Text style={styles.warningNoteText}>
                  La liberación forzada requiere confirmar el motivo y finaliza la sesión del
                  usuario.
                </Text>
              </View>
            </View>
          ) : null}

          {/* PESTAÑA 4: USUARIOS DEL LABORATORIO, ROLES Y ALTA/BAJA */}
          {!loading && activeTab === 'usuarios' ? (
            <View style={styles.card}>
              <Text style={styles.sectionEyebrow}>USUARIOS DEL LABORATORIO</Text>

              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={16} color="#64748B" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Buscar por nombre o matrícula..."
                  placeholderTextColor="#94A3B8"
                  value={userQuery}
                  onChangeText={setUserQuery}
                />
                {userQuery.length > 0 ? (
                  <TouchableOpacity onPress={() => setUserQuery('')}>
                    <Ionicons name="close-circle" size={17} color="#94A3B8" />
                  </TouchableOpacity>
                ) : null}
              </View>

              <View style={styles.filterChipsRow}>
                {['Todos', 'Activo', 'Inactivo'].map((st) => (
                  <TouchableOpacity
                    key={st}
                    style={[
                      styles.miniChip,
                      userStatusFilter === st && styles.miniChipActive,
                    ]}
                    onPress={() => setUserStatusFilter(st)}
                  >
                    <Text
                      style={[
                        styles.miniChipText,
                        userStatusFilter === st && styles.miniChipTextActive,
                      ]}
                    >
                      {st}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {usersError ? (
                <View style={styles.warningNote}>
                  <Text style={styles.warningNoteText}>
                    {usersError} Verifica la ruta ADMIN_ENDPOINTS.users en Swagger.
                  </Text>
                </View>
              ) : null}

              {filteredUsers.length === 0 ? (
                <Text style={styles.emptyText}>No se encontraron usuarios.</Text>
              ) : (
                filteredUsers.map((u) => {
                  const uid = String(u.id || u._id);
                  const originalRol = u.rol || 'USER';
                  const displayedRol = pendingRoles[uid] || originalRol;
                  const isActive = u.activo !== false && u.estatus !== 'Inactivo';
                  const hasChanged = Boolean(pendingRoles[uid]);
                  const isSelf = isCurrentUser(u);
                  const isStatusBusy = togglingUserId === uid;

                  return (
                    <View
                      key={uid}
                      style={[styles.listCard, hasChanged && styles.listCardChanged]}
                    >
                      <View style={styles.listCardHeader}>
                        <View style={styles.flex}>
                          <Text style={styles.listPrimary}>
                            {u.nombre || 'Sin nombre'}
                            {isSelf ? ' (Tú)' : ''}
                          </Text>
                          <Text style={styles.listSecondary}>{u.email}</Text>
                        </View>
                        <View
                          style={[
                            styles.statusPill,
                            isActive ? styles.pillActive : styles.pillInactive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusPillText,
                              isActive ? styles.pillActiveText : styles.pillInactiveText,
                            ]}
                          >
                            {isActive ? 'Activo' : 'Inactivo'}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.listMeta}>
                        <Text style={styles.bold}>Matrícula: </Text>
                        {u.matricula || '---'}
                      </Text>

                      <View style={styles.roleSwitchRow}>
                        <Text style={styles.roleSwitchLabel}>Rol asignado:</Text>
                        <View style={styles.roleButtons}>
                          {['USER', 'ADMIN'].map((r) => {
                            const selected = displayedRol === r;
                            return (
                              <TouchableOpacity
                                key={r}
                                style={[
                                  styles.roleBtn,
                                  selected &&
                                    (r === 'ADMIN'
                                      ? styles.roleBtnAdmin
                                      : styles.roleBtnUser),
                                  isSelf && styles.btnDisabled,
                                ]}
                                onPress={() => handleRoleSelect(uid, originalRol, r)}
                                disabled={isSelf}
                              >
                                <Text
                                  style={[
                                    styles.roleBtnText,
                                    selected &&
                                      (r === 'ADMIN'
                                        ? styles.roleBtnAdminText
                                        : styles.roleBtnUserText),
                                  ]}
                                >
                                  {r}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>

                      {!isSelf ? (
                        <TouchableOpacity
                          style={[
                            styles.userStatusBtn,
                            isActive ? styles.userDeactivateBtn : styles.userReactivateBtn,
                            isStatusBusy && styles.btnDisabled,
                          ]}
                          onPress={() => handleToggleUserStatus(u)}
                          disabled={isStatusBusy}
                        >
                          {isStatusBusy ? (
                            <ActivityIndicator
                              size="small"
                              color={isActive ? '#B91C1C' : '#047857'}
                            />
                          ) : (
                            <Text
                              style={
                                isActive
                                  ? styles.userDeactivateText
                                  : styles.userReactivateText
                              }
                            >
                              {isActive ? 'Dar de baja cuenta' : 'Reactivar cuenta'}
                            </Text>
                          )}
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  );
                })
              )}

              <TouchableOpacity
                style={[
                  styles.primaryBtn,
                  { marginTop: 12 },
                  (savingRoles || pendingCount === 0) && styles.btnDisabled,
                ]}
                onPress={handleSaveRoles}
                disabled={savingRoles || pendingCount === 0}
              >
                {savingRoles ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    {pendingCount > 0
                      ? `Guardar cambios de roles (${pendingCount})`
                      : 'Guardar cambios de roles'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Modal reutilizable para selectores en formularios de registro */}
      <Modal
        visible={Boolean(pickerConfig)}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerConfig(null)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setPickerConfig(null)}
          />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{pickerConfig?.title}</Text>
            {(pickerConfig?.options || []).map((opt) => (
              <TouchableOpacity
                key={opt}
                style={styles.modalOption}
                onPress={() => {
                  pickerConfig?.onSelect(opt);
                  setPickerConfig(null);
                }}
              >
                <Text
                  style={[
                    styles.modalOptionText,
                    pickerConfig?.selected === opt && {
                      color: '#E10600',
                      fontWeight: '700',
                    },
                  ]}
                >
                  {opt}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* Modal Editar Computadora */}
      <Modal
        visible={Boolean(editPcTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditPcTarget(null)}
      >
        <KeyboardAvoidingView style={styles.modalOverlay} behavior="padding">
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setEditPcTarget(null)}
          />
          <View style={[styles.modalCard, styles.modalCardTall]}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>Editar computadora</Text>

              <Text style={styles.label}>Número de inventario *</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej. CMP-1013"
                placeholderTextColor="#94A3B8"
                value={editPcForm.numeroInventario}
                onChangeText={(text) =>
                  setEditPcForm((prev) => ({ ...prev, numeroInventario: text }))
                }
                autoCapitalize="characters"
              />

              <Text style={styles.label}>Laboratorio *</Text>
              <View style={styles.filterChipsRow}>
                {withCurrentOption(LAB_OPTIONS, editPcForm.laboratorio).map((lab) => (
                  <TouchableOpacity
                    key={lab}
                    style={[
                      styles.miniChip,
                      editPcForm.laboratorio === lab && styles.miniChipActive,
                    ]}
                    onPress={() =>
                      setEditPcForm((prev) => ({ ...prev, laboratorio: lab }))
                    }
                  >
                    <Text
                      style={[
                        styles.miniChipText,
                        editPcForm.laboratorio === lab && styles.miniChipTextActive,
                      ]}
                    >
                      {lab}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Especificaciones técnicas *</Text>
              <TextInput
                style={styles.input}
                placeholder="Intel Core i5 · 16 GB RAM · SSD 512 GB"
                placeholderTextColor="#94A3B8"
                value={editPcForm.especificaciones}
                onChangeText={(text) =>
                  setEditPcForm((prev) => ({ ...prev, especificaciones: text }))
                }
              />

              <Text style={styles.label}>Sistema operativo</Text>
              <View style={styles.filterChipsRow}>
                {withCurrentOption(OS_OPTIONS, editPcForm.sistemaOperativo).map((os) => (
                  <TouchableOpacity
                    key={os}
                    style={[
                      styles.miniChip,
                      editPcForm.sistemaOperativo === os && styles.miniChipActive,
                    ]}
                    onPress={() =>
                      setEditPcForm((prev) => ({ ...prev, sistemaOperativo: os }))
                    }
                  >
                    <Text
                      style={[
                        styles.miniChipText,
                        editPcForm.sistemaOperativo === os && styles.miniChipTextActive,
                      ]}
                    >
                      {os}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Periféricos incluidos</Text>
              <View style={styles.checkboxGroup}>
                {INCLUDED_PERIPHERALS.map((item) => {
                  const checked = editPcForm.perifericosIncluidos.includes(item);
                  return (
                    <TouchableOpacity
                      key={item}
                      style={styles.checkboxItem}
                      onPress={() => toggleEditIncludedPeripheral(item)}
                    >
                      <View style={[styles.checkboxBox, checked && styles.checkboxChecked]}>
                        {checked ? (
                          <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                        ) : null}
                      </View>
                      <Text style={styles.checkboxLabel}>{item}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setEditPcTarget(null)}
                >
                  <Text style={styles.cancelBtnText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmForceBtn, savingEditPc && styles.btnDisabled]}
                  onPress={handleSaveEditComputer}
                  disabled={savingEditPc}
                >
                  {savingEditPc ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.confirmForceText}>Guardar cambios</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Editar Periférico */}
      <Modal
        visible={Boolean(editPeriphTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditPeriphTarget(null)}
      >
        <KeyboardAvoidingView style={styles.modalOverlay} behavior="padding">
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setEditPeriphTarget(null)}
          />
          <View style={[styles.modalCard, styles.modalCardTall]}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>Editar equipo periférico</Text>

              <Text style={styles.label}>Tipo de equipo *</Text>
              <View style={styles.filterChipsRow}>
                {withCurrentOption(PERIPHERAL_TYPES, editPeriphForm.tipo).map((tipo) => (
                  <TouchableOpacity
                    key={tipo}
                    style={[
                      styles.miniChip,
                      editPeriphForm.tipo === tipo && styles.miniChipActive,
                    ]}
                    onPress={() =>
                      setEditPeriphForm((prev) => ({ ...prev, tipo }))
                    }
                  >
                    <Text
                      style={[
                        styles.miniChipText,
                        editPeriphForm.tipo === tipo && styles.miniChipTextActive,
                      ]}
                    >
                      {tipo}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Número de serie *</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej. EP-X49-00281"
                placeholderTextColor="#94A3B8"
                value={editPeriphForm.numeroSerie}
                onChangeText={(text) =>
                  setEditPeriphForm((prev) => ({ ...prev, numeroSerie: text }))
                }
                autoCapitalize="characters"
              />

              <Text style={styles.label}>Laboratorio *</Text>
              <View style={styles.filterChipsRow}>
                {withCurrentOption(LAB_OPTIONS, editPeriphForm.laboratorio).map((lab) => (
                  <TouchableOpacity
                    key={lab}
                    style={[
                      styles.miniChip,
                      editPeriphForm.laboratorio === lab && styles.miniChipActive,
                    ]}
                    onPress={() =>
                      setEditPeriphForm((prev) => ({ ...prev, laboratorio: lab }))
                    }
                  >
                    <Text
                      style={[
                        styles.miniChipText,
                        editPeriphForm.laboratorio === lab && styles.miniChipTextActive,
                      ]}
                    >
                      {lab}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Marca y modelo *</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej. Epson PowerLite X49"
                placeholderTextColor="#94A3B8"
                value={editPeriphForm.marcaModelo}
                onChangeText={(text) =>
                  setEditPeriphForm((prev) => ({ ...prev, marcaModelo: text }))
                }
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setEditPeriphTarget(null)}
                >
                  <Text style={styles.cancelBtnText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmForceBtn, savingEditPeriph && styles.btnDisabled]}
                  onPress={handleSaveEditPeripheral}
                  disabled={savingEditPeriph}
                >
                  {savingEditPeriph ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.confirmForceText}>Guardar cambios</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal de confirmación de liberación forzada */}
      <Modal
        visible={Boolean(releaseTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setReleaseTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setReleaseTarget(null)}
          />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Confirmar liberación forzada</Text>
            <Text style={styles.modalSub}>
              Finalizarás la sesión activa de{' '}
              <Text style={styles.bold}>
                {releaseTarget?.usuario || 'este usuario'}
              </Text>{' '}
              en{' '}
              <Text style={styles.bold}>
                {releaseTarget?.pc || releaseTarget?.numeroInventario || 'la estación'}
              </Text>
              .
            </Text>

            <Text style={styles.label}>Motivo *</Text>
            <TextInput
              style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
              placeholder="Ej. Usuario se retiró sin liberar o mantenimiento urgente..."
              placeholderTextColor="#94A3B8"
              value={releaseMotivo}
              onChangeText={setReleaseMotivo}
              multiline
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setReleaseTarget(null)}
              >
                <Text style={styles.cancelBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmForceBtn, Boolean(releasingId) && styles.btnDisabled]}
                onPress={handleConfirmForceRelease}
                disabled={Boolean(releasingId)}
              >
                {releasingId ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.confirmForceText}>Forzar liberación</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F4F6F8' },
  flex: { flex: 1 },
  content: { padding: 14, paddingBottom: 110 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  eyebrow: { fontSize: 11, fontWeight: '800', color: '#0F766E', letterSpacing: 0.6 },
  pageTitle: { fontSize: 22, fontWeight: '800', color: '#1E293B', marginTop: 2 },
  refreshBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FDE8E8',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FAD2D2',
  },
  kpiGrid: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  kpiCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  kpiNumber: { fontSize: 20, fontWeight: '800' },
  kpiLabel: { fontSize: 10, fontWeight: '600', color: '#64748B', marginTop: 2 },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 2,
    borderRadius: 9,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    elevation: 1,
  },
  segmentText: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  segmentTextActive: { color: '#E10600' },
  loadingBox: { paddingVertical: 40, alignItems: 'center' },
  loadingText: { marginTop: 10, fontSize: 13, color: '#64748B' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionEyebrow: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F766E',
    letterSpacing: 0.6,
    marginBottom: 14,
  },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: '#0F172A',
    marginBottom: 12,
  },
  dropdown: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 12,
    backgroundColor: '#FFFFFF',
  },
  dropdownText: { fontSize: 14, color: '#1E293B' },
  checkboxGroup: { flexDirection: 'row', gap: 16, marginBottom: 16, marginTop: 4 },
  checkboxItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checkboxBox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: { backgroundColor: '#E10600', borderColor: '#E10600' },
  checkboxLabel: { fontSize: 13, color: '#334155', fontWeight: '600' },
  primaryBtn: {
    backgroundColor: '#E10600',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnDisabled: { opacity: 0.55 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 8,
    marginBottom: 10,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#0F172A', padding: 0 },
  filterChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  miniChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  miniChipActive: { backgroundColor: '#FDE8E8', borderColor: '#E10600' },
  miniChipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  miniChipTextActive: { color: '#E10600' },
  listCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    backgroundColor: '#F8FAFC',
  },
  listCardChanged: {
    borderColor: '#E10600',
    backgroundColor: '#FFF5F5',
  },
  listCardWarn: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  listCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
    gap: 8,
  },
  listPrimary: { fontSize: 14, fontWeight: '800', color: '#1E293B' },
  listSecondary: { fontSize: 12, color: '#64748B', marginTop: 1 },
  scheduleText: { fontSize: 12, fontWeight: '700', color: '#0F766E' },
  listMeta: { fontSize: 12, color: '#334155', marginBottom: 3 },
  bold: { fontWeight: '700', color: '#1E293B' },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  editBtnText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  greenBtnInline: {
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#047857',
  },
  greenBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  outlineAmberBtnInline: {
    borderWidth: 1,
    borderColor: '#D97706',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  outlineAmberBtnText: { color: '#B45309', fontSize: 12, fontWeight: '700' },
  occupiedHintBox: { flex: 1, justifyContent: 'center' },
  closedBadgeInline: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  outlineRedBtn: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#E10600',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  outlineRedBtnText: { color: '#E10600', fontSize: 12, fontWeight: '700' },
  closedBadge: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  warningNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    padding: 10,
    marginTop: 6,
  },
  warningNoteText: { flex: 1, fontSize: 11, color: '#92400E', lineHeight: 16 },
  emptyText: { textAlign: 'center', color: '#64748B', fontSize: 13, paddingVertical: 20 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  pillActive: { backgroundColor: '#DCFCE7' },
  pillWarn: { backgroundColor: '#FEF3C7' },
  pillBusy: { backgroundColor: '#FEE2E2' },
  pillInactive: { backgroundColor: '#E2E8F0' },
  statusPillText: { fontSize: 10, fontWeight: '800' },
  pillActiveText: { color: '#166534' },
  pillWarnText: { color: '#B45309' },
  pillBusyText: { color: '#B91C1C' },
  pillInactiveText: { color: '#475569' },
  roleSwitchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  roleSwitchLabel: { fontSize: 12, fontWeight: '600', color: '#475569' },
  roleButtons: { flexDirection: 'row', gap: 6 },
  roleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  roleBtnUser: { borderColor: '#0F766E', backgroundColor: '#ECFDF5' },
  roleBtnAdmin: { borderColor: '#E10600', backgroundColor: '#FDE8E8' },
  roleBtnText: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  roleBtnUserText: { color: '#0F766E' },
  roleBtnAdminText: { color: '#E10600' },
  userStatusBtn: {
    marginTop: 10,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
  },
  userDeactivateBtn: { borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' },
  userReactivateBtn: { borderColor: '#86EFAC', backgroundColor: '#F0FDF4' },
  userDeactivateText: { fontSize: 12, fontWeight: '700', color: '#B91C1C' },
  userReactivateText: { fontSize: 12, fontWeight: '700', color: '#047857' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 18, zIndex: 2 },
  modalCardTall: { maxHeight: '85%' },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#1E293B', marginBottom: 12 },
  modalSub: { fontSize: 13, color: '#475569', lineHeight: 19, marginBottom: 14 },
  modalOption: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalOptionText: { fontSize: 14, color: '#334155' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  cancelBtnText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  confirmForceBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#E10600',
    alignItems: 'center',
  },
  confirmForceText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});

export default AdminScreen;