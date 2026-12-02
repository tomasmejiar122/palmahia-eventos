import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirPermiso } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { Encabezado } from "@/components/ui";
import { FormPresupuesto } from "@/components/form-presupuesto";
import { crearEvento } from "../acciones";

export const metadata = { title: "Nuevo evento" };

export default async function NuevoEventoPage() {
  const u = await requerirPermiso("crear_presupuesto");
  const db = await getDb();
  const rubros = await db
    .select({ id: schema.rubros.id, nombre: schema.rubros.nombre, tipo: schema.rubros.tipo })
    .from(schema.rubros)
    .where(eq(schema.rubros.activo, true))
    .orderBy(asc(schema.rubros.orden));

  return (
    <div className="max-w-5xl">
      <Encabezado
        titulo="Nuevo evento"
        sub={
          puede(u.rol, "aprobar_presupuesto")
            ? "El presupuesto queda aprobado al guardarlo."
            : "El presupuesto queda pendiente de aprobación de Valentina."
        }
      />
      <FormPresupuesto action={crearEvento} rubros={rubros} conPatrocinadores textoBoton="Crear evento" />
    </div>
  );
}
