import mysql from "mysql2/promise";

async function runETL() {
  const oltp = await mysql.createConnection({
    host: "127.0.0.1",
    user: "root",
    password: "",
    database: "rental_oltp"
  });

  const dw = await mysql.createConnection({
    host: "127.0.0.1",
    user: "root",
    password: "",
    database: "rental_dw"
  });

  const [rows] = await oltp.execute("SELECT * FROM Sewa");

  for (let row of rows) {
    let durasi = null;
    if (row.tgl_kembali) {
      const tglSewa = new Date(row.tgl_sewa);
      const tglKembali = new Date(row.tgl_kembali);
      durasi = Math.ceil((tglKembali - tglSewa) / (1000 * 60 * 60 * 24));
    }

    const [existing] = await dw.execute(
      "SELECT id_waktu FROM Dim_Waktu WHERE tanggal = ?",
      [row.tgl_sewa]
    );
    let idWaktu;
    if (existing.length > 0) {
      idWaktu = existing[0].id_waktu;
    } else {
      const tgl = new Date(row.tgl_sewa);
      const hari = tgl.getDate();
      const bulan = tgl.getMonth() + 1;
      const tahun = tgl.getFullYear();
      const kuartal = Math.floor((bulan - 1) / 3) + 1;
      const [insertRes] = await dw.execute(
        "INSERT INTO Dim_Waktu (tanggal, hari, bulan, tahun, kuartal) VALUES (?,?,?,?,?)",
        [row.tgl_sewa, hari, bulan, tahun, kuartal]
      );
      idWaktu = insertRes.insertId;
    }

    await dw.execute(
      `REPLACE INTO Fact_Sewa 
       (id_sewa, id_pelanggan, id_kendaraan, id_driver, id_waktu, total_biaya, durasi_sewa, status)
       VALUES (?,?,?,?,?,?,?,?)`,
      [
        row.id_sewa,
        row.id_pelanggan,
        row.id_kendaraan,
        row.id_driver,
        idWaktu,
        row.total_biaya,
        durasi,
        row.status
      ]
    );

    console.log(`ETL sukses untuk transaksi sewa ${row.id_sewa}`);
  }

  await oltp.end();
  await dw.end();
  console.log("ETL selesai 🚀");
}

runETL().catch(console.error);
