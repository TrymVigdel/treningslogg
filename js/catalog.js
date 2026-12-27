/*
 * Utstyr, hjelpemuskler og utførelse for startøvelsene.
 * Bygger på tekstdataene i github.com/hasaneyldrm/exercises-dataset
 * (MIT, © 2026 Hasan Emir Yıldırım), kortet ned og oversatt. Se LISENS-ovelsesdata.txt.
 * Ingen bilder derfra brukes. datasetId viser hvilken post teksten kommer fra; tom betyr at teksten er skrevet for denne appen.
 */
(function (root) {
  'use strict';
  const e = (datasetId, equipment, secondary, steps) => ({ datasetId, equipment, secondary, steps });

  root.Catalog = {
    benkpress: e('0025', 'Stang', ['Triceps', 'Skuldre'], [
      'Ligg på benken med føttene i gulvet og grep litt bredere enn skuldrene.',
      'Senk stanga rolig til brystet med albuene inntil.', 'Press opp til strake armer.']),
    'incline-benkpress': e('0047', 'Stang og skråbenk', ['Skuldre', 'Triceps'], [
      'Still benken på rundt 45 grader.', 'Senk stanga rolig til øvre del av brystet.', 'Press opp uten å miste kontakten med benken.']),
    'incline-smith': e('', 'Smith-maskin og skråbenk', ['Skuldre', 'Triceps'], [
      'Sett benken på rundt 30–45 grader midt under stanga.', 'Vri stanga løs og senk den rolig til øvre del av brystet.', 'Press opp, og vri stanga fast når du er ferdig.']),
    'incline-manualer': e('', 'Manualer og skråbenk', ['Skuldre', 'Triceps'], [
      'Sett benken på rundt 30–45 grader og start med manualene ved skuldrene.', 'Press opp til strake armer over øvre bryst.', 'Senk rolig til du kjenner strekk i brystet.']),
    'pec-deck': e('0596', 'Maskin', ['Skuldre'], [
      'Juster setet og ha ryggen mot puta.', 'Før håndtakene sammen foran brystet med lett bøyde albuer.', 'Klem, og la brystet strekkes rolig tilbake.']),
    pushdown: e('0201', 'Kabel', [], [
      'Grip stanga på høy trinse og hold albuene inntil kroppen.', 'Press ned til armene er strake.', 'Slipp rolig opp uten å flytte overarmen.']),
    'pushdown-en-hand': e('1723', 'Kabel', [], [
      'Stå vendt mot kabelen og grip med én hånd.', 'Lås albuen inntil siden og press ned til strak arm.', 'Rolig tilbake. Bytt arm.']),
    'jm-press': e('0052', 'Stang', ['Bryst', 'Skuldre'], [
      'Ligg på benken med grep rundt skulderbredde.', 'Senk stanga mot øvre bryst ved å bøye albuene, med albuene pekende framover.', 'Press opp igjen. Start lett.']),
    skulderpress: e('0091', 'Stang', ['Triceps', 'Rygg'], [
      'Sitt rett med stanga i skulderhøyde.', 'Press over hodet til strake armer.', 'Senk rolig til skuldrene.']),
    sidehev: e('', 'Kabel', ['Rygg'], [
      'Stå sidelengs til kabelen med lav trinse og grip med hånden lengst unna.', 'Løft ut til armen er vannrett, med lett bøyd albue.', 'Senk rolig. Bytt arm.']),
    'rear-delt-fly': e('0602', 'Maskin', ['Rygg'], [
      'Sitt vendt mot puta med brystet inntil.', 'Før armene ut og bakover med lett bøyde albuer.', 'Hold kort, og la dem gå rolig tilbake.']),
    'face-pull': e('0203', 'Kabel med tau', ['Rygg', 'Biceps'], [
      'Sett trinsa i ansiktshøyde.', 'Trekk tauet mot ansiktet med høye albuer.', 'Hold kort og slipp rolig.']),
    pullups: e('0652', 'Kroppsvekt', ['Biceps'], [
      'Heng med strake armer, håndflatene vendt fra deg.', 'Trekk skulderbladene sammen og dra brystet mot stanga.', 'Senk helt ned igjen.']),
    chins: e('1326', 'Kroppsvekt', ['Biceps'], [
      'Heng med håndflatene mot deg.', 'Dra deg opp til haken er over stanga.', 'Senk rolig.']),
    'close-grip-row': e('0861', 'Kabel', ['Biceps'], [
      'Sitt med lett bøyde knær og smalt grep.', 'Trekk mot magen og klem skulderbladene sammen.', 'Strekk armene rolig ut igjen.']),
    'wide-grip-row': e('0218', 'Kabel', ['Biceps', 'Skuldre'], [
      'Bredt overgrep, lett framoverlent.', 'Trekk stanga mot nedre del av brystet.', 'Slipp rolig til strake armer.']),
    'sittende-roing': e('0861', 'Kabel', ['Biceps'], [
      'Sitt stødig med rak rygg.', 'Trekk håndtaket mot kroppen.', 'Slipp rolig tilbake.']),
    nedtrekk: e('0198', 'Kabel', ['Biceps'], [
      'Sett lårputa stramt.', 'Trekk stanga ned mot øvre bryst.', 'La armene strekkes rolig opp.']),
    'preacher-curl': e('0070', 'Stang og preacher-benk', [], [
      'Overarmene hviler på puta, undergrep.', 'Curl opp uten å løfte albuene.', 'Senk rolig nesten helt ut.']),
    bicepscurl: e('0294', 'Manualer', [], [
      'Stå rett med albuene inntil.', 'Curl opp mot skuldrene.', 'Senk rolig.']),
    hammercurl: e('', 'Kabel med tau', [], [
      'Grip tauet på lav trinse med håndflatene mot hverandre.', 'Curl opp med overarmene i ro.', 'Senk rolig.']),
    markloft: e('0032', 'Stang', ['Sete', 'Rygg'], [
      'Føtter i hoftebredde, stanga tett på leggene.', 'Rak rygg. Press fra med beina og skyv hoftene fram.', 'Senk med kontroll langs beina.']),
    kneboy: e('0043', 'Stang', ['Sete', 'Bakside lår', 'Mage'], [
      'Stanga på øvre rygg, tærne litt ut.', 'Sett deg ned til lårene er minst vannrette.', 'Press opp gjennom hælene.']),
    frontboy: e('0042', 'Stang', ['Sete', 'Mage'], [
      'Stanga foran på skuldrene, høye albuer.', 'Ned med overkroppen oppreist.', 'Press opp.']),
    beinpress: e('0739', 'Slede', ['Sete', 'Bakside lår'], [
      'Føttene i skulderbredde på plata.', 'Senk rolig ved å bøye knærne.', 'Press ut uten å låse knærne.']),
    hacksquat: e('0743', 'Slede', ['Sete', 'Bakside lår'], [
      'Rygg og skuldre mot putene.', 'Ned til lårene er vannrette.', 'Press opp gjennom hælene.']),
    'bulgarsk-utfall': e('0410', 'Manualer og benk', ['Sete', 'Bakside lår'], [
      'Bakre fot på benken.', 'Senk til fremre lår er vannrett.', 'Press opp. Bytt bein.']),
    utspark: e('0585', 'Maskin', [], [
      'Knærne i flukt med maskinens ledd.', 'Strekk knærne og hold kort på toppen.', 'Senk rolig.']),
    larcurl: e('0586', 'Maskin', ['Legger'], [
      'Ligg på magen med puta mot hælene.', 'Curl opp uten å løfte hoftene.', 'Senk rolig.']),
    'sittende-larcurl': e('0599', 'Maskin', ['Legger'], [
      'Puta rett over anklene, lårstøtten stramt.', 'Bøy knærne så langt du kan.', 'Rolig tilbake.']),
    'rumensk-markloft': e('0085', 'Stang', ['Sete', 'Rygg'], [
      'Lett bøy i knærne.', 'Skyv hoftene bak og senk stanga langs beina.', 'Kjenn strekken, og skyv hoftene fram.']),
    'hip-thrust': e('1409', 'Stang', ['Bakside lår'], [
      'Stanga over hoftene, øvre rygg støttet.', 'Løft hoftene til kroppen er rett.', 'Klem setet og senk rolig.']),
    tahev: e('0605', 'Maskin', [], [
      'Forfoten på kanten, skuldrene under putene.', 'Press høyt opp på tå.', 'Senk til god strekk.']),
  };
})(self);
