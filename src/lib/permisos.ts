export type Rol =
  | "admin"
  | "produccion"
  | "diseno"
  | "promociones"
  | "ejecucion"
  | "mercadeo"
  | "mesero";

export const NOMBRE_ROL: Record<Rol, string> = {
  admin: "Administración",
  produccion: "Producción",
  diseno: "Diseño",
  promociones: "Promociones",
  ejecucion: "Ejecución",
  mercadeo: "Mercadeo y reservas",
  mesero: "Mesero",
};

export type Accion =
  | "ver_todo"
  | "crear_presupuesto"
  | "aprobar_presupuesto"
  | "editar_presupuesto"
  | "gestionar_patrocinios"
  | "disenar"
  | "gestionar_contenido"
  | "aprobar_contenido"
  | "gestionar_promociones"
  | "gestionar_carta"
  | "registrar_gasto"
  | "aprobar_solicitud"
  | "gestionar_reservas"
  | "usar_pos"
  | "registrar_en_vivo"
  | "legalizar"
  | "llenar_cierre"
  | "administrar";

const PERMISOS: Record<Rol, Accion[] | "*"> = {
  admin: "*",
  produccion: [
    "ver_todo",
    "crear_presupuesto",
    "editar_presupuesto",
    "gestionar_patrocinios",
    "gestionar_contenido",
    "aprobar_contenido",
    "registrar_gasto",
  ],
  diseno: ["ver_todo", "disenar", "gestionar_patrocinios", "gestionar_contenido", "gestionar_carta"],
  promociones: ["ver_todo", "gestionar_promociones", "gestionar_carta"],
  ejecucion: ["ver_todo", "llenar_cierre", "registrar_gasto"],
  mercadeo: [
    "ver_todo",
    "registrar_gasto",
    "gestionar_reservas",
    "usar_pos",
    "registrar_en_vivo",
    "legalizar",
  ],
  mesero: ["usar_pos"],
};

export function puede(rol: Rol, accion: Accion): boolean {
  const p = PERMISOS[rol];
  return p === "*" || p.includes(accion);
}
