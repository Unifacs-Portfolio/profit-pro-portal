import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { brl } from "@/lib/format";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/vendas")({
  ssr: false,
  head: () => ({ meta: [{ title: "Vendas — SixSeven Logistica" }] }),
  component: SalesPage,
});

type Product = { id: string; name: string; cost_price: number; sale_price: number; stock: number };
type Sale = {
  id: string; product_id: string; quantity: number;
  unit_price: number; unit_cost: number; sold_at: string;
};

function SalesPage() {
  const qc = useQueryClient();

  const { data: products = [] } = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("*").order("name");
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

  const productMap = new Map(products.map((p) => [p.id, p]));
  const [open, setOpen] = useState(false);

  const delMut = useMutation({
    mutationFn: async (sale: Sale) => {
      const { error } = await supabase.from("sales").delete().eq("id", sale.id);
      if (error) throw error;
      // restore stock
      const prod = productMap.get(sale.product_id);
      if (prod) {
        await supabase.from("products").update({ stock: prod.stock + sale.quantity }).eq("id", prod.id);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sales"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      toast.success("Venda removida e estoque restaurado");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Vendas</h1>
            <p className="text-sm text-muted-foreground">Registre saídas e acompanhe o histórico.</p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button disabled={products.length === 0}>
                <Plus className="mr-2 size-4" /> Nova venda
              </Button>
            </DialogTrigger>
            <SaleForm products={products} onDone={() => setOpen(false)} />
          </Dialog>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{sales.length} venda(s)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Produto</TableHead>
                    <TableHead className="text-right">Qtd</TableHead>
                    <TableHead className="text-right">Preço un.</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Lucro</TableHead>
                    <TableHead className="w-16"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sales.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                        Nenhuma venda registrada.
                      </TableCell>
                    </TableRow>
                  )}
                  {sales.map((s) => {
                    const total = Number(s.unit_price) * s.quantity;
                    const lucro = (Number(s.unit_price) - Number(s.unit_cost)) * s.quantity;
                    return (
                      <TableRow key={s.id}>
                        <TableCell className="text-muted-foreground">
                          {new Date(s.sold_at).toLocaleString("pt-BR", {
                            day: "2-digit", month: "2-digit", year: "numeric",
                            hour: "2-digit", minute: "2-digit",
                          })}
                        </TableCell>
                        <TableCell className="font-medium">
                          {productMap.get(s.product_id)?.name ?? "—"}
                        </TableCell>
                        <TableCell className="text-right">{s.quantity}</TableCell>
                        <TableCell className="text-right">{brl(Number(s.unit_price))}</TableCell>
                        <TableCell className="text-right font-medium">{brl(total)}</TableCell>
                        <TableCell className="text-right text-success">{brl(lucro)}</TableCell>
                        <TableCell>
                          <Button size="icon" variant="ghost"
                            onClick={() => { if (confirm("Remover venda?")) delMut.mutate(s); }}>
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

function SaleForm({ products, onDone }: { products: Product[]; onDone: () => void }) {
  const qc = useQueryClient();
  const [productId, setProductId] = useState<string>("");
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("");

  const selected = products.find((p) => p.id === productId);

  const mut = useMutation({
    mutationFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada");
      if (!selected) throw new Error("Selecione um produto");
      const quantity = Number(qty);
      if (quantity > selected.stock) throw new Error("Quantidade maior que o estoque");
      const unit_price = Number(price) || Number(selected.sale_price);

      const { error: sErr } = await supabase.from("sales").insert({
        user_id: user.id,
        product_id: selected.id,
        quantity,
        unit_price,
        unit_cost: Number(selected.cost_price),
      });
      if (sErr) throw sErr;

      const { error: pErr } = await supabase.from("products")
        .update({ stock: selected.stock - quantity }).eq("id", selected.id);
      if (pErr) throw pErr;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sales"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      toast.success("Venda registrada");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Registrar venda</DialogTitle>
      </DialogHeader>
      <form onSubmit={(e) => { e.preventDefault(); mut.mutate(); }} className="space-y-3">
        <div className="space-y-2">
          <Label>Produto</Label>
          <Select value={productId} onValueChange={(v) => {
            setProductId(v);
            const p = products.find((x) => x.id === v);
            if (p) setPrice(String(p.sale_price));
          }}>
            <SelectTrigger><SelectValue placeholder="Selecione um produto" /></SelectTrigger>
            <SelectContent>
              {products.map((p) => (
                <SelectItem key={p.id} value={p.id} disabled={p.stock === 0}>
                  {p.name} — estoque: {p.stock}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label>Quantidade</Label>
            <Input type="number" min="1" required value={qty}
              onChange={(e) => setQty(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Preço unitário (R$)</Label>
            <Input type="number" step="0.01" min="0" required value={price}
              onChange={(e) => setPrice(e.target.value)} />
          </div>
        </div>
        {selected && (
          <p className="rounded-md bg-muted p-3 text-sm">
            Custo unitário: <strong>{brl(Number(selected.cost_price))}</strong> ·
            Lucro estimado: <strong className="text-success">
              {brl((Number(price) - Number(selected.cost_price)) * Number(qty))}
            </strong>
          </p>
        )}
        <DialogFooter>
          <Button type="submit" disabled={mut.isPending || !productId}>Registrar</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
