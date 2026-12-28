/**
 * Layar saat aplikasi sedang menyala. Ikut dirender server, jadi tampil sebelum JavaScript jalan.
 * Bantuan muncul lewat CSS setelah 10 detik, sehingga tetap ada walau berkas aplikasi gagal dimuat.
 * id "layar-memuat" dipakai SKRIP_PEMULIHAN sebagai tanda aplikasi belum menyala.
 */
export function LayarMemuat() {
  return (
    <div
      id="layar-memuat"
      role="status"
      className="flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center"
    >
      <span className="h-7 w-7 animate-spin rounded-full border-[3px] border-border border-t-primary" />
      <p className="text-[13px] text-muted-foreground">Memuat aplikasi…</p>
      <div className="bantuan-memuat text-[13px]">
        <p>Lebih lama dari biasanya. Periksa koneksi internet, lalu muat ulang.</p>
        <a
          href=""
          className="mt-2 inline-block rounded bg-primary px-4 py-2 font-semibold text-primary-foreground"
        >
          Muat ulang
        </a>
      </div>
    </div>
  );
}

/**
 * Bila berkas aplikasi gagal dimuat sebelum aplikasi menyala (mis. versi baru sedang dipasang),
 * halaman dimuat ulang sendiri, paling banyak sekali per menit. Setelah menyala tidak pernah memuat
 * ulang, agar isian petugas tidak hilang.
 */
export const SKRIP_PEMULIHAN = `(function(){
var t=0;
function ulang(){
if(t||!document.getElementById("layar-memuat"))return;
try{var k="lis-muat-ulang",l=Number(sessionStorage.getItem(k)||0);
if(Date.now()-l<60000)return;sessionStorage.setItem(k,String(Date.now()))}catch(e){return}
t=setTimeout(function(){location.reload()},1500)}
addEventListener("error",function(e){var x=e.target;
if(x&&x.tagName==="SCRIPT"&&String(x.src).indexOf("/assets/")>0)ulang()},true);
addEventListener("unhandledrejection",function(e){
if(/dynamically imported module|module script failed/i.test(String(e.reason&&e.reason.message)))ulang()});
})()`;
