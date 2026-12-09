import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TestRouter } from "@/test/router";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { describe, expect, it, vi, beforeEach } from "vitest";
import BookingDetail from "../BookingDetail";

/**
 * Ronda 4 (FE4-02): si la reserva falla al cargar, debe mostrarse
 * QueryErrorState y NUNCA el mensaje de "no encontrada" (que induciría al
 * usuario a pensar que el registro no existe, cuando en realidad es un
 * error de red).
 */

const useBookingMock = vi.fn();
const useBookingExtensionsMock = vi.fn();
const access = vi.hoisted(() => ({ allowed: true, quotes: true }));
const transportQueryFn = vi.fn();

vi.mock("../../hooks/useBookings", () => ({
  useBooking: () => useBookingMock(),
}));

vi.mock("@/features/deliveries", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/features/deliveries")>(),
  deliveryQueries: {
    list: ({ bookingId }: { bookingId: string }) => ({
      queryKey: ["deliveries", bookingId],
      queryFn: transportQueryFn,
    }),
  },
}));
vi.mock("@/hooks/rbac", () => ({ useHasModuleAccess: (module: string) => module === "Cotizaciones" ? access.quotes : access.allowed, useHasFinancialAccess: () => true }));
vi.mock("../../components/BookingActions", () => ({ BookingActions: () => null }));
vi.mock("../../components/BookingStatusHistory", () => ({ BookingStatusHistory: () => null }));
vi.mock("../../components/booking-detail/BookingBillingCard", () => ({ BookingBillingCard: () => null }));

vi.mock("../../hooks/bookingActions/useBookingExtensions", () => ({
  useBookingExtensions: () => useBookingExtensionsMock(),
  useExtensionRebillAuthorizations: () => ({ data: [] }),
}));

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function BookingWithOrigin({ origin }: { origin?: string }) {
  const location = useLocation();
  const navigate = useNavigateTransition();
  return <>
    <output data-testid="booking-url">{location.pathname}{location.searchStr}</output>
    {location.pathname === "/" ? <button onClick={() => navigate("/bookings/bk-1", { state: { calendarReturnTo: origin } })}>Abrir desde origen</button> : <BookingDetail />}
  </>;
}

function renderPage(origin?: string) {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <TestRouter initialEntries={[origin ? "/" : "/bookings/bk-1"]} path="/bookings/$id">
        <BookingWithOrigin origin={origin} />
      </TestRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  useBookingMock.mockReset();
  useBookingExtensionsMock.mockReset();
  transportQueryFn.mockReset();
  transportQueryFn.mockResolvedValue([]);
  access.allowed = true; access.quotes = true;
  useBookingExtensionsMock.mockReturnValue({ data: undefined, isLoading: false, isError: false, isFetchedAfterMount: true, fetchStatus: "idle", refetch: vi.fn() });
});

describe("BookingDetail (FE4-02)", () => {
  it.each([
    ["confirmed", "Confirmado", "2026-10-31", "2026-11-07", "8 días"],
    ["completed", "Completado", "2026-11-07", "2026-11-07", "1 día"],
    ["cancelled", "Cancelado", "2026-11-01", "2026-11-30", "30 días"],
  ])("keeps equipment, inclusive period and %s status together before contact details", async (status, statusLabel, startDate, endDate, duration) => {
    const equipment = "Montacargas de prueba con nombre operativo completo y largo";
    const model = "Modelo de prueba con capacidad y especificaciones completas";
    useBookingMock.mockReturnValue({
      data: {
        id: "bk-1", booking_number: "RSV-0001", status,
        forklifts: { name: equipment, model },
        customer_name: "Cliente de prueba con nombre largo",
        customer_contact: "Contacto administrativo de prueba",
        site_contact_name: "Contacto operativo de prueba",
        site_contact_phone: "555 010 0101",
        start_date: startDate, end_date: endDate,
      },
      isLoading: false, isError: false, refetch: vi.fn(),
    });
    renderPage();

    const summary = await screen.findByRole("region", { name: "Resumen de la reserva" });
    expect(within(summary).getByText(equipment)).toBeInTheDocument();
    expect(within(summary).getByText(model)).toBeInTheDocument();
    expect(within(summary).getByText(statusLabel)).toBeInTheDocument();
    expect(within(summary).getByText(duration)).toBeInTheDocument();
    expect(summary.querySelectorAll("time")).toHaveLength(2);
    expect(summary.querySelectorAll("time")[0]).toHaveAttribute("datetime", startDate);
    expect(summary.querySelectorAll("time")[1]).toHaveAttribute("datetime", endDate);
    const customer = screen.getByText("Cliente de prueba con nombre largo");
    expect(summary.compareDocumentPosition(customer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("Contacto administrativo de prueba")).toBeInTheDocument();
    expect(screen.getByText("Contacto operativo de prueba")).toBeInTheDocument();
    expect(screen.getByText("555 010 0101")).toBeInTheDocument();
  });

  it("N5: Volver returns to the exact calendar date, view and range", async () => {
    useBookingMock.mockReturnValue({
      data: { id: "bk-1", booking_number: "RSV-0001", status: "confirmed", customer_name: "Cliente", start_date: "2026-11-05", end_date: "2026-11-07" },
      isLoading: false, isError: false, refetch: vi.fn(),
    });
    renderPage("/calendar?date=2026-11-12&view=gantt&range=week");
    fireEvent.click(await screen.findByRole("button", { name: "Abrir desde origen" }));
    fireEvent.click(await screen.findByRole("button", { name: "Volver" }));
    await waitFor(() => expect(screen.getByTestId("booking-url")).toHaveTextContent("/calendar?date=2026-11-12&view=gantt&range=week"));
  });

  it.each(["https://example.com/calendar", "//example.com/calendar", "/calendar-elsewhere?date=2026-11-12"])("N5: ignores an invalid origin %s", async (origin) => {
    useBookingMock.mockReturnValue({ data: undefined, isLoading: false, isError: false, refetch: vi.fn() });
    renderPage(origin);
    fireEvent.click(await screen.findByRole("button", { name: "Abrir desde origen" }));
    fireEvent.click(await screen.findByRole("button", { name: "Volver" }));
    await waitFor(() => expect(screen.getByTestId("booking-url")).toHaveTextContent("/bookings"));
  });

  it("muestra QueryErrorState cuando la reserva falla, no el mensaje de 'no encontrada'", async () => {
    useBookingMock.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch: vi.fn() });

    renderPage();

    expect(await screen.findByText("No se pudo cargar la reserva")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reintentar/i })).toBeInTheDocument();
    expect(screen.queryByText("Reserva no encontrada")).not.toBeInTheDocument();
  });

  it.each([true, false])("shows the origin quote only with permission (allowed=%s), before operations", async (allowed) => {
    access.quotes = allowed;
    useBookingMock.mockReturnValue({
      data: { id: "bk-1", quote_id: "quote-origin", booking_number: "RSV-0001", status: "confirmed", return_status: null,
        customer_name: "Cliente", start_date: "2026-11-01", end_date: "2026-11-15" },
      isLoading: false, isError: false, refetch: vi.fn(),
    });
    renderPage();
    await screen.findByRole("region", { name: "Siguiente paso de la renta" });
    const origin = screen.queryByRole("link", { name: "Ver cotización de origen" });
    if (allowed) {
      expect(origin).toHaveAttribute("href", "/quotes/quote-origin");
      const transports = screen.getByText("Transportes de la reserva");
      expect((origin?.compareDocumentPosition(transports) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    } else expect(origin).not.toBeInTheDocument();
  });

  it("no consulta transportes ni declara un falso vacío sin permiso de Entregas", async () => {
    access.allowed = false;
    useBookingMock.mockReturnValue({
      data: { id: "bk-1", booking_number: "RSV-0001", status: "confirmed", customer_name: "Cliente", start_date: "2026-10-05", end_date: "2026-10-07" },
      isLoading: false, isError: false, refetch: vi.fn(),
    });
    renderPage();
    expect(await screen.findByText(/Tu rol no tiene acceso a los transportes/)).toBeInTheDocument();
    await waitFor(() => expect(transportQueryFn).not.toHaveBeenCalled());
    expect(screen.queryByText(/aún no tiene transportes/)).not.toBeInTheDocument();
  });
});
