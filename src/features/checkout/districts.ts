/** Bangladesh districts (64): Dhaka first (most orders), then alphabetical.
 *  Thanas for major districts; thana falls back to free text where not listed. */
export const DISTRICTS = [
  "Dhaka","Bagerhat","Bandarban","Barguna","Barishal","Bhola","Bogura","Brahmanbaria",
  "Chandpur","Chapainawabganj","Chattogram","Chuadanga","Cox's Bazar","Cumilla","Dinajpur","Faridpur",
  "Feni","Gaibandha","Gazipur","Gopalganj","Habiganj","Jamalpur","Jashore","Jhalokati",
  "Jhenaidah","Joypurhat","Khagrachhari","Khulna","Kishoreganj","Kurigram","Kushtia","Lakshmipur",
  "Lalmonirhat","Madaripur","Magura","Manikganj","Meherpur","Moulvibazar","Munshiganj","Mymensingh",
  "Naogaon","Narail","Narayanganj","Narsingdi","Natore","Netrokona","Nilphamari","Noakhali",
  "Pabna","Panchagarh","Patuakhali","Pirojpur","Rajbari","Rajshahi","Rangamati","Rangpur",
  "Satkhira","Shariatpur","Sherpur","Sirajganj","Sunamganj","Sylhet","Tangail","Thakurgaon",
] as const;
export const THANAS: Record<string, string[]> = {
  Dhaka: ["Mirpur","Uttara","Mohammadpur","Dhanmondi","Gulshan","Banani","Badda","Motijheel","Jatrabari","Savar","Keraniganj","Nawabganj","Dohar","Tejgaon","Rampura","Khilgaon","Pallabi","Kafrul","Shyampur","Demra","Hazaribagh","Lalbagh","Wari","Kotwali","Ramna","Shahbagh","Airport","Cantonment","Khilkhet","Vatara","Adabor","Sher-e-Bangla Nagar"],
  Chattogram: ["Kotwali","Pahartali","Double Mooring","Panchlaish","Chandgaon","Bayazid","Halishahar","Patenga","Karnaphuli","Bakalia","Chawkbazar","Khulshi","Akbar Shah","Sadarghat","Bandar","EPZ","Sitakunda","Hathazari","Patiya","Raozan","Rangunia","Anwara","Boalkhali"],
  Gazipur: ["Gazipur Sadar","Tongi","Kaliakair","Kapasia","Sreepur","Kaliganj"],
  Narayanganj: ["Narayanganj Sadar","Fatullah","Siddhirganj","Bandar","Rupganj","Sonargaon","Araihazar"],
  Khulna: ["Khulna Sadar","Sonadanga","Khalishpur","Daulatpur","Khan Jahan Ali","Harintana","Labanchora","Aranghata","Dumuria","Batiaghata","Paikgachha"],
  Rajshahi: ["Boalia","Rajpara","Motihar","Shah Makhdum","Paba","Godagari","Tanore","Bagha","Charghat","Durgapur"],
  Sylhet: ["Sylhet Sadar","Dakshin Surma","Beanibazar","Golapganj","Fenchuganj","Balaganj","Bishwanath","Companiganj","Gowainghat","Jaintiapur","Kanaighat","Zakiganj"],
  Barishal: ["Barishal Sadar","Bakerganj","Babuganj","Banaripara","Gaurnadi","Hizla","Mehendiganj","Muladi","Wazirpur","Agailjhara"],
  Cumilla: ["Cumilla Sadar","Cumilla Sadar Dakshin","Barura","Brahmanpara","Burichang","Chandina","Chauddagram","Daudkandi","Debidwar","Homna","Laksam","Meghna","Monohorgonj","Muradnagar","Nangalkot","Titas"],
  Rangpur: ["Rangpur Sadar","Badarganj","Gangachara","Kaunia","Mithapukur","Pirgachha","Pirganj","Taraganj"],
  Mymensingh: ["Mymensingh Sadar","Bhaluka","Dhobaura","Fulbaria","Gaffargaon","Gauripur","Haluaghat","Ishwarganj","Muktagachha","Nandail","Phulpur","Trishal","Tarakanda"],
};
