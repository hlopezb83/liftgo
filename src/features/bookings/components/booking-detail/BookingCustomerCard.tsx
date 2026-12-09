import { Link } from "@tanstack/react-router";
import { InfoRow } from "@/components/forms/InfoRow";
import { UserIcon, PhoneIcon } from "@/components/icons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Props {
  customerId?: string | null;
  canViewCustomer?: boolean;
  customerName?: string | null;
  customerContact?: string | null;
  siteContactName?: string | null;
  siteContactPhone?: string | null;
}

export function BookingCustomerCard({
  customerId,
  canViewCustomer = false,
  customerName,
  customerContact,
  siteContactName,
  siteContactPhone,
}: Props) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <UserIcon className="h-4 w-4 text-muted-foreground" /> Cliente
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <InfoRow
          label="Nombre"
          value={
            customerId && canViewCustomer && customerName ? (
              <Link
                to="/customers/$id"
                params={{ id: customerId }}
                className="text-primary hover:underline focus-visible:outline-none focus-visible:underline"
              >
                {customerName}
              </Link>
            ) : (
              customerName || "—"
            )
          }
        />
        <InfoRow label="Contacto" value={customerContact || "—"} />
        {siteContactName && <InfoRow label="Contacto en sitio" value={siteContactName} />}
        {siteContactPhone && (
          <InfoRow
            label={<span className="flex items-center gap-1"><PhoneIcon className="h-3 w-3" /> Tel. sitio</span>}
            value={/\d/.test(siteContactPhone) ? (
              <a
                className="text-primary hover:underline focus-visible:underline"
                href={`tel:${siteContactPhone.replace(/[^\d+]/g, "")}`}
              >
                {siteContactPhone}
              </a>
            ) : siteContactPhone}
          />
        )}
      </CardContent>
    </Card>
  );
}
