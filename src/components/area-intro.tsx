type AreaIntroProps = {
  title: string;
  greeting: string;
  children: React.ReactNode;
};

/** Heading block at the top of an area's home page. */
export function AreaIntro({ title, greeting, children }: AreaIntroProps) {
  return (
    <section className="flex max-w-prose flex-col gap-3">
      <p className="text-sm text-muted-foreground">{greeting}</p>
      <h1 className="text-2xl leading-tight font-bold tracking-tight [font-stretch:112%] sm:text-3xl">{title}</h1>
      <div className="text-base text-muted-foreground">{children}</div>
    </section>
  );
}
