import { AreaIntro } from "@/components/area-intro";
import { requireArea } from "@/lib/auth/require-area";

export default async function AdminHome() {
  const { user } = await requireArea("admin");
  return (
    <AreaIntro title="Painel do administrador" greeting={`Olá, ${user.name}`}>
      <p>Produção, pedidos, estoque e financeiro aparecem aqui conforme cada módulo for ativado.</p>
    </AreaIntro>
  );
}
