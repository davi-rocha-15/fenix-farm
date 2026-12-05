import { AreaIntro } from "@/components/area-intro";
import { requireArea } from "@/lib/auth/require-area";

export default async function InvestidorHome() {
  const { user } = await requireArea("investidor");
  return (
    <AreaIntro title="Área do investidor" greeting={`Olá, ${user.name}`}>
      <p>Aqui você vai acompanhar as vendas da sua máquina, o repasse do mês e os meses já pagos.</p>
    </AreaIntro>
  );
}
