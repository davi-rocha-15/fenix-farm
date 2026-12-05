import { AreaIntro } from "@/components/area-intro";
import { requireArea } from "@/lib/auth/require-area";

export default async function ExpositorHome() {
  const { user } = await requireArea("expositor");
  return (
    <AreaIntro title="Área do expositor" greeting={`Olá, ${user.name}`}>
      <p>Aqui você vai acompanhar as peças da Fenix na sua loja, as remessas e os acertos.</p>
    </AreaIntro>
  );
}
