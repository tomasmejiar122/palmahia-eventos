import { asc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirPermiso } from "@/lib/sesion";
import { NOMBRE_ROL, type Rol } from "@/lib/permisos";
import { Encabezado, Seccion } from "@/components/ui";
import { FormAccion, Enviar } from "@/components/form-accion";
import { actualizarRubro, actualizarUsuario, crearRubro, crearUsuario } from "./acciones";

export const metadata = { title: "Administración" };

function SelectRol({ valor }: { valor?: Rol }) {
  return (
    <select name="rol" className="campo" defaultValue={valor ?? "mesero"}>
      {(Object.keys(NOMBRE_ROL) as Rol[]).map((r) => (
        <option key={r} value={r}>
          {NOMBRE_ROL[r]}
        </option>
      ))}
    </select>
  );
}

export default async function AdminPage() {
  await requerirPermiso("administrar");
  const db = await getDb();
  const usuarios = await db.select().from(schema.usuarios).orderBy(asc(schema.usuarios.nombre));
  const rubros = await db.select().from(schema.rubros).orderBy(asc(schema.rubros.orden), asc(schema.rubros.id));

  return (
    <>
      <Encabezado titulo="Administración" sub="Usuarios (ingresan con cédula + PIN) y catálogo de rubros." />
      <div className="space-y-6">
        <Seccion titulo="Nuevo usuario">
          <FormAccion action={crearUsuario} className="grid gap-3 md:grid-cols-5">
            <div className="md:col-span-2">
              <label className="etiqueta">Nombre</label>
              <input name="nombre" className="campo" required />
            </div>
            <div>
              <label className="etiqueta">Cédula</label>
              <input name="cedula" inputMode="numeric" className="campo" required />
            </div>
            <div>
              <label className="etiqueta">Rol</label>
              <SelectRol />
            </div>
            <div>
              <label className="etiqueta">PIN (4–6 dígitos)</label>
              <input name="pin" inputMode="numeric" maxLength={6} className="campo" required />
            </div>
            <div className="md:col-span-5">
              <Enviar>Crear usuario</Enviar>
            </div>
          </FormAccion>
        </Seccion>

        <Seccion titulo={`Usuarios (${usuarios.length})`}>
          <div className="space-y-2">
            {usuarios.map((u) => (
              <FormAccion
                key={u.id}
                action={actualizarUsuario.bind(null, u.id)}
                className={`grid items-end gap-2 rounded-xl border border-linea p-3 md:grid-cols-[2fr_1fr_1.4fr_1fr_auto_auto] ${u.activo ? "" : "opacity-50"}`}
              >
                <div>
                  <label className="etiqueta">Nombre</label>
                  <input name="nombre" className="campo" defaultValue={u.nombre} />
                </div>
                <div>
                  <label className="etiqueta">Cédula</label>
                  <p className="py-2 text-sm">{u.cedula}</p>
                </div>
                <div>
                  <label className="etiqueta">Rol</label>
                  <SelectRol valor={u.rol} />
                </div>
                <div>
                  <label className="etiqueta">Nuevo PIN</label>
                  <input name="pin" inputMode="numeric" maxLength={6} className="campo" placeholder="Sin cambio" />
                </div>
                <label className="flex items-center gap-2 pb-2 text-sm">
                  <input type="checkbox" name="activo" defaultChecked={u.activo} className="accent-naranja" /> Activo
                </label>
                <Enviar className="boton-sec">Guardar</Enviar>
              </FormAccion>
            ))}
          </div>
        </Seccion>

        <Seccion titulo="Rubros del presupuesto">
          <FormAccion action={crearRubro} className="mb-4 flex flex-wrap items-end gap-2">
            <div className="min-w-60 flex-1">
              <label className="etiqueta">Nuevo rubro</label>
              <input name="nombre" className="campo" required />
            </div>
            <select name="tipo" className="campo w-40" defaultValue="variable">
              <option value="fijo">Fijo</option>
              <option value="variable">Variable</option>
            </select>
            <Enviar>Agregar</Enviar>
          </FormAccion>
          <div className="space-y-2">
            {rubros.map((r) => (
              <FormAccion
                key={r.id}
                action={actualizarRubro.bind(null, r.id)}
                className={`flex flex-wrap items-center gap-2 ${r.activo ? "" : "opacity-50"}`}
                mostrarOk={false}
              >
                <input name="nombre" className="campo min-w-60 flex-1" defaultValue={r.nombre} />
                <select name="tipo" className="campo w-36" defaultValue={r.tipo}>
                  <option value="fijo">Fijo</option>
                  <option value="variable">Variable</option>
                </select>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="activo" defaultChecked={r.activo} className="accent-naranja" /> Activo
                </label>
                <Enviar className="boton-mini" pendiente="…">Guardar</Enviar>
              </FormAccion>
            ))}
          </div>
        </Seccion>
      </div>
    </>
  );
}
