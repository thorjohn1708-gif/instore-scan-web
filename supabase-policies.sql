-- Jalankan di Supabase Dashboard > SQL Editor.
-- Kebijakan ini mengizinkan akun Web Scanner yang sudah login membaca riwayat
-- milik Web Scanner dan hanya menambahkan scan Web yang sesuai aturan.
-- Aplikasi Web tidak melakukan UPDATE atau DELETE.

create policy "web scanner authenticated insert"
on public.scan_data
for insert
to authenticated
with check (
    device_name = 'WEB-SCANNER'
    and operator_name in ('Faisal', 'Ali', 'Nadila')
    and status = 'NORMAL'
    and expedition in ('SPX', 'J&T', 'J&T CARGO', 'JNE', 'LEX')
);

create policy "web scanner authenticated read"
on public.scan_data
for select
to authenticated
using (device_name = 'WEB-SCANNER');

-- Catatan keamanan penting:
-- Project ini sebelumnya memiliki policy anon SELECT/INSERT/UPDATE yang permisif.
-- Policy di atas TIDAK menutup akses anon yang sudah ada.
-- Jangan menghapus policy anon sebelum aplikasi Android dipindahkan ke pola
-- autentikasi/backend yang sesuai, karena Android saat ini mungkin masih memakainya.
-- Periksa juga policy authenticated UPDATE lama. Aplikasi Web ini tidak memerlukannya.
