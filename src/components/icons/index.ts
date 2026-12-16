/**
 * Registro central de íconos.
 *
 * Regla del proyecto: NINGÚN archivo fuera de `src/components/icons/` debe
 * importar directamente de `lucide-react`. En su lugar:
 *
 *   import { DeleteIcon, EditIcon, AddIcon } from "@/components/icons";
 *
 * Preferir SIEMPRE el alias semántico sobre el nombre crudo de lucide:
 *
 *   ✅ import { DeleteIcon } from "@/components/icons";
 *   ❌ import { DeleteIcon } from "@/components/icons";
 *
 * Íconos sin alias canónico se re-exportan tal cual (bloque 2) para casos
 * ad-hoc y decorativos.
 *
 * Ganancias:
 *   1. Consolida duplicados semánticos (Check/CheckCircle/CheckCircle2 → SuccessIcon).
 *   2. Renombrar/cambiar de librería sin tocar 247 archivos.
 *   3. Enforce vía ESLint (no-restricted-imports sobre lucide-react).
 *
 * Tabla rápida por dominio:
 *   CRUD             → AddIcon, EditIcon, DeleteIcon, SaveIcon, DuplicateIcon,
 *                      RefreshIcon, DownloadIcon, UploadIcon, ViewIcon, HideIcon,
 *                      SearchIcon, RemoveIcon, UndoIcon, ResetIcon
 *   Feedback/estado  → SuccessIcon, WarnIcon, ErrorIcon, InfoAlertIcon, InfoIcon,
 *                      SpinnerIcon
 *   Navegación       → ChevronLeft/Right/Up/DownIcon, BackIcon, CloseIcon, HomeIcon
 *   Dominio LiftGo   → FleetIcon, MaintenanceIcon, DocumentIcon, InvoiceIcon,
 *                      MoneyIcon, RevenueIcon, PaymentIcon, CostIcon, ExpenseIcon,
 *                      CalendarIcon, ClockIcon, UserIcon, UsersIcon,
 *                      CompanyIcon, SupplierIcon, SecurityIcon, InventoryIcon,
 *                      WaitingPartsIcon, HistoryIcon, PhoneIcon, EmailIcon,
 *                      LocationIcon, BankIcon, DealIcon, StampIcon, SignIcon,
 *                      DeliveryIcon, VerifiedDocIcon, OverdueIcon, SettingsIcon,
 *                      DashboardIcon, ChartIcon, TrendingUpIcon,
 *                      TrendingDownIcon, TargetIcon, TrophyIcon, ActivityIcon,
 *                      StarIcon, HelpIcon, KeyIcon, FilterIcon, OpenLinkIcon
 */

// -----------------------------------------------------------------------------
// 1. Aliases semánticos canónicos — usar SIEMPRE que aplique la acción.
// -----------------------------------------------------------------------------
export {
  // Acciones CRUD
  Plus as AddIcon,
  Pencil as EditIcon,
  DeleteIcon as DeleteIcon,
  Save as SaveIcon,
  Copy as DuplicateIcon,
  RefreshCw as RefreshIcon,
  Download as DownloadIcon,
  Upload as UploadIcon,
  Eye as ViewIcon,
  EyeOff as HideIcon,
  Search as SearchIcon,
  Minus as RemoveIcon,
  Undo2 as UndoIcon,
  RotateCcw as ResetIcon,
  // Estado / feedback (dedupe: CheckCircle/CheckCircle2 → SuccessIcon; Check → CheckIcon para controles de selección)
  Check as CheckIcon,
  CheckCircle2 as SuccessIcon,
  AlertTriangle as WarnIcon,
  XCircle as ErrorIcon,
  AlertCircle as InfoAlertIcon,
  Info as InfoIcon,
  Loader2 as SpinnerIcon,
  // Navegación
  ChevronRight as ChevronRightIcon,
  ChevronDown as ChevronDownIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronUp as ChevronUpIcon,
  ArrowLeft as BackIcon,
  X as CloseIcon,
  Home as HomeIcon,
  // Dominio LiftGo
  Truck as FleetIcon,
  Wrench as MaintenanceIcon,
  FileText as DocumentIcon,
  Receipt as InvoiceIcon,
  DollarSign as MoneyIcon,
  CircleDollarSign as RevenueIcon,
  HandCoins as PaymentIcon,
  Banknote as CostIcon,
  Wallet as ExpenseIcon,
  Calendar as CalendarIcon,
  CalendarX as OverdueIcon,
  Clock as ClockIcon,
  User as UserIcon,
  Users as UsersIcon,
  Building2 as CompanyIcon,
  Factory as SupplierIcon,
  ShieldCheck as SecurityIcon,
  Package as InventoryIcon,
  PackageSearch as WaitingPartsIcon,
  History as HistoryIcon,
  Phone as PhoneIcon,
  MapPin as LocationIcon,
  Landmark as BankIcon,
  Stamp as StampIcon,
  FileSignature as SignIcon,
  Send as DeliveryIcon,
  FileCheck2 as VerifiedDocIcon,
  Settings as SettingsIcon,
  LayoutDashboard as DashboardIcon,
  BarChart3 as ChartIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  Target as TargetIcon,
  Trophy as TrophyIcon,
  Activity as ActivityIcon,
  Star as StarIcon,
  HelpCircle as HelpIcon,
  KeyRound as KeyIcon,
  SlidersHorizontal as FilterIcon,
  Mail as EmailIcon,
  ExternalLink as OpenLinkIcon,
} from "lucide-react";

// -----------------------------------------------------------------------------
// 2. Re-export explícito — sólo íconos usados sin alias canónico (evita inflar
//    el Worker SSR con los ~2,000 íconos completos de lucide-react).
// -----------------------------------------------------------------------------
export {
  ArrowDown,
  ArrowDownCircle,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  ArrowUpCircle,
  ArrowUpDown,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Camera,
  ChevronsUpDown,
  Circle,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  Edit,
  Eraser,
  File,
  FileClock,
  FileCode2,
  FileDown,
  FileSpreadsheet,
  FileUp,
  FileWarning,
  Forklift,
  Fuel,
  Gauge,
  GitCompareArrows,
  Globe,
  GripVertical,
  Hash,
  Image,
  ImageIcon,
  Inbox,
  Layers,
  LayoutGrid,
  Link,
  List,
  Lock,
  LogOut,
  Medal,
  Megaphone,
  Menu,
  MessageSquare,
  MessageSquarePlus,
  Moon,
  MoreHorizontal,
  PackageCheck,
  PackageOpen,
  PanelLeft,
  Paperclip,
  Percent,
  PhoneCall,
  PieChart,
  PlusCircle,
  Repeat,
  Rows3,
  ScrollText,
  ShieldAlert,
  ShoppingCart,
  Sparkles,
  StickyNote,
  Sun,
  Tag,
  Unlink,
  UserPlus,
  UserX,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

// -----------------------------------------------------------------------------
// 3. Tipo estándar para consumidores.
// -----------------------------------------------------------------------------
export type { LucideIcon } from "lucide-react";
