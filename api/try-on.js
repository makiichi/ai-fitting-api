import { createClient } from '@supabase/supabase-js';
import Replicate from 'replicate';

// 鍵の読み込み
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const replicate = new Replicate({ auth: process.env.REPLICATE_API_TOKEN });

export default async function handler(req, res) {
  // WordPressからの通信（POST）以外は弾く
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const { clientId, userImage, garmentImage } = req.body;

  try {
    // ① Supabaseで今の回数をチェック
    const { data: client, error } = await supabase
      .from('client_usage')
      .select('*')
      .eq('client_id', clientId)
      .single();

    if (error || !client) return res.status(403).json({ error: '店舗が見つかりません' });

    // ② 上限に達していたらストップ
    if (client.current_count >= client.monthly_limit) {
      return res.status(429).json({ error: 'LIMIT_EXCEEDED' });
    }

    // ③ ReplicateでAI合成を実行（※IDM-VTONの場合）
    const output = await replicate.run(
      "yisol/idm-vton:c871bb9b046607b680449ecbae55fd8c6d945e0a1948644bf2361b3d021d3ff4",
      {
        input: { garm_img: garmentImage, human_img: userImage, category: "upper_body" }
      }
    );

    // ④ Supabaseの回数を＋1する
    await supabase
      .from('client_usage')
      .update({ current_count: client.current_count + 1 })
      .eq('client_id', clientId);

    // ⑤ 完成した画像をWordPressに返す
    return res.status(200).json({ success: true, imageUrl: output });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'サーバーエラー' });
  }
}
