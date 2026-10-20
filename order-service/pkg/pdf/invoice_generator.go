package pdf

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/jung-kurt/gofpdf"
)

type InvoiceItemData struct {
	SKU         string
	ProductName string
	Qty         int
	UnitPrice   float64
	Subtotal    float64
}

type InvoiceDocumentData struct {
	InvoiceNumber string
	OrderID       string
	OrderDate     time.Time
	StoreName     string
	StoreAddress  string
	SalesRepName  string
	TotalAmount   float64
	Items         []InvoiceItemData
}

// FormatRupiah memformat angka desimal menjadi string mata uang Indonesia (Rp x.xxx.xxx).
func FormatRupiah(amount float64) string {
	valStr := fmt.Sprintf("%.0f", amount)
	n := len(valStr)
	if n <= 3 {
		return "Rp " + valStr
	}

	var sb strings.Builder
	sb.WriteString("Rp ")
	remainder := n % 3
	if remainder > 0 {
		sb.WriteString(valStr[:remainder])
		if remainder < n {
			sb.WriteString(".")
		}
	}

	for i := remainder; i < n; i += 3 {
		sb.WriteString(valStr[i : i+3])
		if i+3 < n {
			sb.WriteString(".")
		}
	}
	return sb.String()
}

// GenerateInvoicePDF me-render berkas PDF dan mengembalikan path file serta ukuran byte.
func GenerateInvoicePDF(data InvoiceDocumentData, outputDir string) (string, int64, error) {
	if err := os.MkdirAll(outputDir, 0755); err != nil {
		return "", 0, fmt.Errorf("failed to create invoice directory: %w", err)
	}

	fileName := fmt.Sprintf("INV-%s.pdf", data.OrderID)
	filePath := filepath.Join(outputDir, fileName)

	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.SetMargins(10, 10, 10)
	pdf.AddPage()

	// 1. Company Header
	pdf.SetFont("Arial", "B", 16)
	pdf.SetTextColor(11, 25, 44) // Brand Obsidian
	pdf.CellFormat(120, 8, "PT ROUTEFORCE DISTRIBUSI PRESISI", "", 0, "L", false, 0, "")

	pdf.SetFont("Arial", "B", 12)
	pdf.SetTextColor(2, 132, 199) // Brand Cobalt
	pdf.CellFormat(70, 8, "FAKTUR & SURAT JALAN", "", 1, "R", false, 0, "")

	pdf.SetFont("Arial", "", 8)
	pdf.SetTextColor(100, 116, 139)
	pdf.CellFormat(120, 4, "Kawasan Pergudangan Logistik Terpadu Blok D-12, Bandung, Jawa Barat", "", 0, "L", false, 0, "")
	pdf.CellFormat(70, 4, fmt.Sprintf("No: %s", data.InvoiceNumber), "", 1, "R", false, 0, "")

	pdf.CellFormat(120, 4, "Layanan Distribusi B2B | www.routeforce.com", "", 0, "L", false, 0, "")
	pdf.CellFormat(70, 4, fmt.Sprintf("Tanggal: %s", data.OrderDate.Format("02 Jan 2006 15:04")), "", 1, "R", false, 0, "")
	pdf.Ln(4)

	// Divider line
	pdf.SetDrawColor(203, 213, 225)
	pdf.SetLineWidth(0.4)
	pdf.Line(10, pdf.GetY(), 200, pdf.GetY())
	pdf.Ln(4)

	// 2. Info Penerima (Store) & Petugas (Sales Rep)
	pdf.SetFont("Arial", "B", 9)
	pdf.SetTextColor(15, 23, 42)
	pdf.CellFormat(95, 5, "TUJUAN PENGIRIMAN / TOKO:", "B", 0, "L", false, 0, "")
	pdf.CellFormat(5, 5, "", "", 0, "L", false, 0, "")
	pdf.CellFormat(90, 5, "DATA PETUGAS & TRANSAKSI:", "B", 1, "L", false, 0, "")

	pdf.SetFont("Arial", "", 9)
	pdf.SetTextColor(51, 65, 85)

	storeAddr := data.StoreAddress
	if len(storeAddr) > 50 {
		storeAddr = storeAddr[:47] + "..."
	}

	pdf.CellFormat(95, 5, fmt.Sprintf("Toko: %s", data.StoreName), "", 0, "L", false, 0, "")
	pdf.CellFormat(5, 5, "", "", 0, "L", false, 0, "")
	pdf.CellFormat(90, 5, fmt.Sprintf("Sales Rep: %s", data.SalesRepName), "", 1, "L", false, 0, "")

	pdf.CellFormat(95, 5, fmt.Sprintf("Alamat: %s", storeAddr), "", 0, "L", false, 0, "")
	pdf.CellFormat(5, 5, "", "", 0, "L", false, 0, "")
	pdf.CellFormat(90, 5, fmt.Sprintf("Order ID: %s", data.OrderID), "", 1, "L", false, 0, "")

	pdf.CellFormat(95, 5, "Status: Outlet Terverifikasi", "", 0, "L", false, 0, "")
	pdf.CellFormat(5, 5, "", "", 0, "L", false, 0, "")
	pdf.CellFormat(90, 5, "Status Dokumen: CONFIRMED (Siap Kirim)", "", 1, "L", false, 0, "")
	pdf.Ln(6)

	// 3. Table Header
	pdf.SetFillColor(241, 245, 249) // Slate-100
	pdf.SetTextColor(15, 23, 42)
	pdf.SetFont("Arial", "B", 8)

	pdf.CellFormat(10, 7, "No", "1", 0, "C", true, 0, "")
	pdf.CellFormat(30, 7, "Kode SKU", "1", 0, "L", true, 0, "")
	pdf.CellFormat(75, 7, "Deskripsi Produk", "1", 0, "L", true, 0, "")
	pdf.CellFormat(15, 7, "Qty", "1", 0, "C", true, 0, "")
	pdf.CellFormat(30, 7, "Harga Satuan", "1", 0, "R", true, 0, "")
	pdf.CellFormat(30, 7, "Subtotal", "1", 1, "R", true, 0, "")

	// 4. Table Body
	pdf.SetFont("Arial", "", 8)
	pdf.SetTextColor(30, 41, 59)

	for idx, item := range data.Items {
		prodName := item.ProductName
		if len(prodName) > 42 {
			prodName = prodName[:39] + "..."
		}

		pdf.CellFormat(10, 6, fmt.Sprintf("%d", idx+1), "1", 0, "C", false, 0, "")
		pdf.CellFormat(30, 6, item.SKU, "1", 0, "L", false, 0, "")
		pdf.CellFormat(75, 6, prodName, "1", 0, "L", false, 0, "")
		pdf.CellFormat(15, 6, fmt.Sprintf("%d", item.Qty), "1", 0, "C", false, 0, "")
		pdf.CellFormat(30, 6, FormatRupiah(item.UnitPrice), "1", 0, "R", false, 0, "")
		pdf.CellFormat(30, 6, FormatRupiah(item.Subtotal), "1", 1, "R", false, 0, "")
	}

	// 5. Total Summary
	pdf.SetFont("Arial", "B", 9)
	pdf.SetFillColor(248, 250, 252)
	pdf.CellFormat(130, 7, "TOTAL NILAI FAKTUR (TERMASUK PPN)", "1", 0, "R", true, 0, "")
	pdf.SetTextColor(2, 132, 199)
	pdf.CellFormat(60, 7, FormatRupiah(data.TotalAmount), "1", 1, "R", true, 0, "")
	pdf.Ln(10)

	// 6. Signatures (3 Kolom)
	pdf.SetFont("Arial", "", 8)
	pdf.SetTextColor(71, 85, 105)

	ySig := pdf.GetY()
	pdf.CellFormat(60, 4, "Diterima Oleh (Toko):", "", 0, "C", false, 0, "")
	pdf.CellFormat(65, 4, "Pengirim / Logistik:", "", 0, "C", false, 0, "")
	pdf.CellFormat(65, 4, "Otorisasi Gudang Pusat:", "", 1, "C", false, 0, "")

	pdf.SetY(ySig + 18)
	pdf.CellFormat(60, 4, "( ................................... )", "", 0, "C", false, 0, "")
	pdf.CellFormat(65, 4, "( ................................... )", "", 0, "C", false, 0, "")
	pdf.CellFormat(65, 4, "( ................................... )", "", 1, "C", false, 0, "")

	pdf.SetFont("Arial", "I", 7)
	pdf.SetTextColor(148, 163, 184)
	pdf.CellFormat(60, 4, "Tanda Tangan & Cap Toko", "", 0, "C", false, 0, "")
	pdf.CellFormat(65, 4, "Nama Jelas Driver", "", 0, "C", false, 0, "")
	pdf.CellFormat(65, 4, "RouteForce Dispatcher", "", 1, "C", false, 0, "")

	// 7. Simpan File ke Disk
	if err := pdf.OutputFileAndClose(filePath); err != nil {
		return "", 0, fmt.Errorf("failed to save invoice pdf: %w", err)
	}

	fileInfo, err := os.Stat(filePath)
	if err != nil {
		return "", 0, fmt.Errorf("failed to stat generated pdf: %w", err)
	}

	return filePath, fileInfo.Size(), nil
}
