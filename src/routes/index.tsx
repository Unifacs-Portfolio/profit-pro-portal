import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { brl, pct } from "@/lib/format";
import {
  Package, TrendingUp, DollarSign, Wallet, PiggyBank, AlertTriangle, Percent,
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
} from "recharts";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Dashboard — SixSeven Logistica" },
      { name: "description", content: "Resumo do estoque, vendas, margem e lucro." },
    ],
  }),
  component: DashboardPage,
});

type Product = { id: string; name: string; cost_price: number; sale_price: number; stock: number };
type Sale = { id: string; product_id: string; quantity: number; unit_price: number; unit_cost: number; sold_at: string };

function DashboardPage() {
  const { data: products = [] } = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("*");
      if (error) throw error;
      return data as Product[];
    },
  });

  const { data: sales = [] } = useQuery({
    queryKey: ["sales"],
    queryFn: async () => {
      const { data, error } = await supabase.from("sales").select("*").order("sold_at", { ascending: false });
      if (error) throw error;
      return data as Sale[];
    },
  });

  const investido = products.reduce((s, p) => s + Number(p.cost_price) * p.stock, 0);
  const valorEstoque = products.reduce((s, p) => s + Number(p.sale_price) * p.stock, 0);
  const itensEmEstoque = products.reduce((s, p) => s + p.stock, 0);
  const lowStock = products.filter((p) => p.stock <= 5).length;

  const receita = sales.reduce((s, v) => s + Number(v.unit_price) * v.quantity, 0);
  const custoVendas = sales.reduce((s, v) => s + Number(v.unit_cost) * v.quantity, 0);
  const lucro = receita - custoVendas;
  const margem = receita > 0 ? (lucro / receita) * 100 : 0;
  const unidadesVendidas = sales.reduce((s, v) => s + v.quantity, 0);

  // Last 14 days chart
  const days: { date: string; receita: number; lucro: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push({ date: d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), receita: 0, lucro: 0 });
    for (const v of sales) {
      if (v.sold_at.slice(0, 10) === key) {
        const r = Number(v.unit_price) * v.quantity;
        const l = (Number(v.unit_price) - Number(v.unit_cost)) * v.quantity;
        days[days.length - 1].receita += r;
        days[days.length - 1].lucro += l;
      }
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Visão geral do estoque e das vendas.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Metric icon={Wallet} label="Valor investido" value={brl(investido)}
            hint={`${itensEmEstoque} itens em estoque`} />
          <Metric icon={Package} label="Valor do estoque" value={brl(valorEstoque)}
            hint={`${products.length} produtos cadastrados`} />
          <Metric icon={DollarSign} label="Receita total" value={brl(receita)}
            hint={`${unidadesVendidas} unidades vendidas`} />
          <Metric icon={PiggyBank} label="Lucro" value={brl(lucro)}
            hint={`Margem ${pct(margem)}`} tone="success" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Metric icon={Percent} label="Margem média" value={pct(margem)} />
          <Metric icon={TrendingUp} label="Custo das vendas" value={brl(custoVendas)} />
          <Metric icon={AlertTriangle} label="Estoque baixo" value={String(lowStock)}
            hint="Produtos com ≤ 5 unidades" tone={lowStock > 0 ? "warning" : undefined} />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Receita e lucro — últimos 14 dias</CardTitle>
            <CardDescription>Comparativo diário em reais.</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={days}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="date" stroke="var(--color-muted-foreground)" fontSize={12} />
                <YAxis stroke="var(--color-muted-foreground)" fontSize={12}
                  tickFormatter={(v) => `R$${v}`} />
                <Tooltip
                  contentStyle={{
                    background: "var(--color-card)",
                    border: "1px solid var(--color-border)",
                    borderRadius: 8,
                  }}
                  formatter={(v: number) => brl(v)}
                />
                <Bar dataKey="receita" fill="var(--color-chart-1)" radius={[4, 4, 0, 0]} name="Receita" />
                <Bar dataKey="lucro" fill="var(--color-chart-2)" radius={[4, 4, 0, 0]} name="Lucro" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Produtos com estoque baixo</CardTitle>
            <CardDescription>5 unidades ou menos.</CardDescription>
          </CardHeader>
          <CardContent>
            {products.filter((p) => p.stock <= 5).length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum produto com estoque baixo.</p>
            ) : (
              <ul className="divide-y">
                {products.filter((p) => p.stock <= 5).map((p) => (
                  <li key={p.id} className="flex items-center justify-between py-2">
                    <span className="font-medium">{p.name}</span>
                    <span className="text-sm text-warning">{p.stock} un.</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

function Metric({
  icon: Icon, label, value, hint, tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string; value: string; hint?: string;
  tone?: "success" | "warning";
}) {
  const toneClass =
    tone === "success" ? "text-success" : tone === "warning" ? "text-warning" : "text-foreground";
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <Icon className="size-4 text-muted-foreground" />
        </div>
        <p className={`mt-2 text-2xl font-semibold tracking-tight ${toneClass}`}>{value}</p>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}
